// 음성 → 글 (브라우저 안, 별도 스레드). 녹음은 이 PC 밖으로 나가지 않는다 — 음성 모델만 huggingface.co 에서 받아 브라우저에 저장해 둔다
// 2026-12-31 실측 (NVIDIA T400 4GB, 한국어 57초): 모델 읽기 뒤 20초, 틀린 낱말 1개
import { type AutomaticSpeechRecognitionPipeline, env, pipeline } from '@huggingface/transformers';
import { RATE } from './split';

/** 말소리 한 구간. 답(part)을 받고 다음 구간을 보낸다. device 는 첫 구간의 것만 쓴다 */
export type ToWorker = { clip: Float32Array; device: Device };
export type FromWorker =
  | { type: 'model'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'part'; text: string }
  | { type: 'error'; message: string };
export type Device = 'webgpu' | 'wasm';
const NO_GPU = 'no gpu adapter'; // transcribe.ts 가 이 글자로 알아본다

env.allowLocalModels = false;
const send = (m: FromWorker) => postMessage(m);

interface Gpu { requestAdapter(): Promise<{ features: { has(f: string): boolean } } | null> }
const adapterOf = () => (navigator as unknown as { gpu?: Gpu }).gpu?.requestAdapter().catch(() => null);

/** 그래픽카드를 쓸 수 있으면 정확한 모델, 없으면 가벼운 모델 (덜 정확하고 느리다) */
async function load(device: Device, half: boolean): Promise<AutomaticSpeechRecognitionPipeline> {
  const files = new Map<string, { loaded: number; total: number }>();
  const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status !== 'progress' || !p.file) return;
    files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
    const sum = (k: 'loaded' | 'total') => [...files.values()].reduce((a, f) => a + f[k], 0);
    send({ type: 'model', loaded: sum('loaded'), total: sum('total') });
  };
  const dtype = device === 'wasm' ? 'q8' : half ? 'q4f16' : 'q4';
  const pipe = await pipeline('automatic-speech-recognition', device === 'webgpu' ? 'onnx-community/whisper-large-v3-turbo' : 'onnx-community/whisper-small', {
    device, dtype: { encoder_model: dtype, decoder_model_merged: dtype }, progress_callback,
  });
  send({ type: 'ready' });
  return pipe;
}

const listen = async (pipe: AutomaticSpeechRecognitionPipeline, clip: Float32Array) => {
  // 말한 길이에 견주어 글자 수를 막는다 — 같은 말을 끝없이 되풀이하는 실수가 오래 끌지 않게
  const out = await pipe(clip, { language: 'ko', task: 'transcribe', max_new_tokens: Math.min(440, 40 + Math.ceil((clip.length / RATE) * 16)) });
  return (Array.isArray(out) ? out[0] : out).text;
};

let pipe: AutomaticSpeechRecognitionPipeline | undefined;
async function open(device: Device) {
  if (device === 'wasm') return load(device, false);
  const adapter = await adapterOf();
  if (!adapter) throw new Error(NO_GPU);
  return load(device, adapter.features.has('shader-f16'));
}

// 실패해도 여기서 다른 모델로 바꾸지 않는다 — 이어 갈지는 resume.ts 가 정하고, 그때마다 새 작업자를 연다 (실패한 모델의 메모리가 남지 않게)
onmessage = async ({ data: { clip, device } }: MessageEvent<ToWorker>) => {
  try {
    pipe ??= await open(device);
    send({ type: 'part', text: await listen(pipe, clip) });
  } catch (e) {
    send({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
