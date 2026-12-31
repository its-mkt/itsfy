import { describe, expect, it, vi } from 'vitest';
import { GiveUp, NoGpu, resume } from '../src/notefy/lib/resume';

vi.spyOn(console, 'warn').mockImplementation(() => {});

/** 구간 10개를 받아쓴다. fail(구간, 장치, 몇 번째 연 것인지)이 오류를 주면 그 구간에서 끊긴다 */
const play = async (fail: (at: number, device: string, opened: number) => Error | undefined, signal = new AbortController().signal, wait = 0) => {
  let next = 0;
  const heard: string[] = [];
  const opened: string[] = [];
  const end = resume(async (device) => {
    opened.push(device);
    while (next < 10) {
      const e = fail(next, device, opened.length);
      if (e) throw e;
      heard.push(`${next++}${device[2]}`); // b = webgpu, s = wasm
    }
  }, () => next, signal, wait);
  return end.then(() => ({ heard, opened, error: null }), (error: unknown) => ({ heard, opened, error }));
};
const lost = new Error('그래픽카드 연결이 끊겼습니다.');

describe('받아쓰기 이어 가기', () => {
  it('끊긴 구간부터 잇고, 빠뜨리거나 두 번 쓰지 않는다', async () => {
    const r = await play((at, _d, n) => (at === 4 && n === 1 ? lost : undefined));
    expect(r).toMatchObject({ error: null, opened: ['webgpu', 'webgpu'] });
    expect(r.heard.join()).toBe('0b,1b,2b,3b,4b,5b,6b,7b,8b,9b');
  });
  it('구간마다 한 번씩 끊겨도 그래픽카드로 끝까지 간다', async () => {
    const seen = new Set<number>();
    const r = await play((at) => (seen.has(at) ? undefined : (seen.add(at), lost)));
    expect(r.error).toBe(null);
    expect(r.opened.every((d) => d === 'webgpu')).toBe(true);
    expect(r.heard).toHaveLength(10);
  });
  it('다시 연 직후 한 번 더 실패해도 가벼운 모델로 바꾸지 않는다', async () => {
    const r = await play((at, _d, n) => (at === 4 && n <= 2 ? lost : undefined));
    expect(r).toMatchObject({ error: null, opened: ['webgpu', 'webgpu', 'webgpu'] });
  });
  it('같은 구간을 거푸 못 넘기면 가벼운 모델로 잇는다', async () => {
    const r = await play((at, d) => (at === 4 && d === 'webgpu' ? lost : undefined));
    expect(r.error).toBe(null);
    expect(r.opened.at(-1)).toBe('wasm');
    expect(r.heard.join()).toBe('0b,1b,2b,3b,4s,5s,6s,7s,8s,9s');
  });
  it('처음부터 그래픽카드가 없으면 바로, 도중에 안 보이면 기다렸다가 다시', async () => {
    expect((await play((_a, d) => (d === 'webgpu' ? new NoGpu() : undefined))).opened).toEqual(['webgpu', 'wasm']);
    expect((await play((at, _d, n) => (at === 4 && n === 1 ? lost : n === 2 ? new NoGpu() : undefined))).opened).toEqual(['webgpu', 'webgpu', 'webgpu']);
  });
  it('가벼운 모델도 못 넘기거나 모델을 못 받으면 그만둔다', async () => {
    expect((await play(() => lost)).error).toBe(lost);
    const no = new GiveUp('음성 모델을 내려받지 못했습니다.');
    expect(await play(() => no)).toMatchObject({ error: no, opened: ['webgpu'] });
  });
  it('기다리는 사이 멈추면 바로 끝난다', async () => {
    const ac = new AbortController();
    setTimeout(() => ac.abort('멈춤'), 10);
    const r = await play(() => lost, ac.signal, 60_000);
    expect(r).toMatchObject({ error: '멈춤', opened: ['webgpu'] });
  });
});
