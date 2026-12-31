// 녹음 파일 → 받아쓴 줄. 파일 열기는 브라우저 기본 기능, 받아쓰기는 whisper.worker.ts
import { GiveUp, NoGpu, resume } from './resume';
import { RATE, splitSpeech, tidyRepeats } from './split';
import type { Device, FromWorker, ToWorker } from './whisper.worker';

/** 2시간 — 더 길면 파일을 펼칠 때 브라우저 메모리가 모자란다 */
export const MAX_SECONDS = 2 * 3600;
export const ACCEPT = '.mp3,.m4a,.wav,.ogg,.webm,.flac,.aac,.mp4,audio/*';

export type Progress =
  | { step: 'open' }
  | { step: 'model'; loaded: number; total: number; /** 끊긴 뒤 이어서 여는 중 */ again: boolean }
  | { step: 'listen'; device: Device; done: number; total: number; /** 받아쓴 만큼으로 어림한 끝나는 시각 (아직 모르면 0) */ endsAt: number };
export interface Line { at: number; text: string }

const LONG = '녹음이 2시간을 넘습니다. 파일을 나눠서 올리세요.';

/** 길이만 먼저 본다 (모르면 0) — 긴 파일을 통째로 펼치기 전에 막는다 */
const secondsOf = (url: string) =>
  new Promise<number>((ok) => {
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => ok(Number.isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => ok(0);
    a.src = url;
  });

async function open(file: File): Promise<Float32Array<ArrayBuffer>> {
  const url = URL.createObjectURL(file);
  try {
    if ((await secondsOf(url)) > MAX_SECONDS) throw new Error(LONG);
  } finally {
    URL.revokeObjectURL(url);
  }
  let a: AudioBuffer;
  try {
    a = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('이 파일에서 소리를 읽지 못했습니다. mp3·m4a·wav 파일인지 확인하고, 다른 형식이면 mp3 로 바꿔 올리세요.');
  }
  if (a.duration > MAX_SECONDS) throw new Error(LONG);
  const pcm = new Float32Array(a.length);
  for (let c = 0; c < a.numberOfChannels; c++) {
    const ch = a.getChannelData(c);
    for (let i = 0; i < pcm.length; i++) pcm[i] += ch[i] / a.numberOfChannels;
  }
  return pcm;
}

const errorOf = (m: string) => {
  if (m === 'no gpu adapter') return new NoGpu(m);
  if (/fetch|network|load model|load file|Could not locate/i.test(m)) return new GiveUp('음성 모델을 내려받지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.');
  if (/memory|allocat/i.test(m)) return new Error('받아쓰는 데 쓸 메모리가 모자랍니다. 다른 탭과 프로그램을 닫고 다시 시도하세요.', { cause: m });
  if (/OrtRun|webgpu|mapAsync|device.*lost/i.test(m)) return new Error('그래픽카드 연결이 끊겼습니다. 그래픽카드를 쓰는 다른 프로그램을 닫고 다시 시도하세요.', { cause: m });
  return new Error(`받아쓰기 실패: ${m}`);
};
/** 이만큼 아무 소식이 없으면 멈춘 것으로 본다 (한 구간은 28초 이하). 가벼운 모델은 원래 느려 넉넉히 */
const SILENT: Record<Device, number> = { webgpu: 3 * 60_000, wasm: 15 * 60_000 };

export async function transcribe(file: File, on: { progress: (p: Progress) => void; opened: (seconds: number) => void; line: (l: Line) => void }, signal: AbortSignal): Promise<void> {
  on.progress({ step: 'open' });
  const pcm = await open(file);
  signal.throwIfAborted();
  on.opened(pcm.length / RATE);
  const spans = splitSpeech(pcm);
  if (!spans.length) throw new Error('녹음에서 말소리를 찾지 못했습니다. 소리가 들리는 파일인지 확인하세요.');
  const total = spans.reduce((a, s) => a + s.end - s.start, 0) / RATE;

  let next = 0; // 다음에 받아쓸 구간
  let done = 0; // 받아쓴 초
  const listen = async (device: Device) => {
    const worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
    let stop = () => {};
    let timer = 0;
    try {
      await new Promise<void>((ok, no) => {
        let since = 0;
        const from = done;
        const again = next > 0;
        const alive = () => {
          clearTimeout(timer);
          timer = window.setTimeout(() => no(new Error('받아쓰기가 응답하지 않습니다. 다른 탭과 프로그램을 닫고 다시 시도하세요.')), SILENT[device]);
        };
        const ask = () => {
          const clip = pcm.slice(spans[next].start, spans[next].end);
          worker.postMessage({ clip, device } satisfies ToWorker, [clip.buffer]);
        };
        stop = () => no(signal.reason);
        signal.addEventListener('abort', stop);
        worker.onerror = (e) => no(errorOf(e.message || '받아쓰기 준비를 하지 못했습니다'));
        worker.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
          alive();
          if (m.type === 'model') on.progress({ step: 'model', loaded: m.loaded, total: m.total, again });
          else if (m.type === 'ready') {
            since = Date.now();
            on.progress({ step: 'listen', device, done, total, endsAt: 0 });
          } else if (m.type === 'part') {
            const s = spans[next++];
            done += (s.end - s.start) / RATE;
            const text = tidyRepeats(m.text);
            if (text) on.line({ at: s.start / RATE, text });
            const now = Date.now();
            on.progress({ step: 'listen', device, done, total, endsAt: now + ((now - since) / (done - from)) * (total - done) });
            if (next < spans.length) ask();
            else ok();
          } else no(errorOf(m.message));
        };
        on.progress({ step: 'model', loaded: 0, total: 0, again });
        alive();
        ask();
      });
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop); // 남겨 두면 펼친 소리(2시간 약 460MB)가 메모리에 남는다
      worker.terminate(); // 그래픽카드 메모리를 돌려준다
    }
  };
  // 긴 녹음 도중 그래픽카드 연결이 끊기기도 한다 (다른 프로그램과 함께 쓸 때, 2026-12-31 실제로 겪음) — 새로 열어 멈춘 구간부터 잇는다
  await resume(listen, () => next, signal);
}

const two = (n: number) => String(n).padStart(2, '0');
export const clock = (sec: number) => {
  const s = Math.floor(sec);
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
};
export const lineText = (l: Line) => `[${clock(l.at)}] ${l.text}`;
