// 받아쓰기가 끊겼을 때 이어 갈지, 가벼운 모델로 바꿀지, 그만둘지 (화면·그래픽카드와 상관없는 판단만)
import type { Device } from './whisper.worker';

/** 다시 해도 소용없는 오류 — 모델을 내려받지 못함 등 */
export class GiveUp extends Error {}
/** 그래픽카드가 보이지 않음 */
export class NoGpu extends Error {}

const WAIT = 1500;
/** 같은 구간에서 이만큼 거푸 실패하면 그래픽카드를 포기한다 */
const TRIES = 3;

/** 기다리는 사이 멈추면 바로 끝낸다 */
const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((ok, no) => {
    const stop = () => (clearTimeout(t), no(signal.reason));
    const t = setTimeout(() => (signal.removeEventListener('abort', stop), ok()), ms);
    signal.addEventListener('abort', stop, { once: true });
  });

/**
 * run 이 끝까지 갈 때까지 멈춘 구간(at)부터 다시 연다. 앞으로 나간 적이 있으면 몇 번이든 잇는다 (긴 녹음은 여러 번 끊길 수 있다).
 * 그래픽카드로 같은 구간을 거푸 못 넘기면 가벼운 모델로, 그것도 안 되면 그만둔다
 */
export async function resume(run: (device: Device) => Promise<void>, at: () => number, signal: AbortSignal, wait = WAIT): Promise<void> {
  let device: Device = 'webgpu';
  for (let stuck = 0; ; ) {
    const start = at();
    try {
      return await run(device);
    } catch (e) {
      if (signal.aborted || e instanceof GiveUp) throw e;
      stuck = at() === start ? stuck + 1 : 0;
      console.warn(`[notefy] 받아쓰기가 끊김 (${device}, ${at() + 1}번째 구간)`, e);
      if (device === 'wasm') {
        if (stuck) throw e;
      } else if (stuck >= TRIES || (e instanceof NoGpu && at() === 0)) {
        device = 'wasm';
        stuck = 0;
        continue;
      }
      await pause(wait * (stuck + 1), signal);
    }
  }
}
