// 녹음을 말하는 구간으로 나눈다 (순수 함수) — 음성 모델은 한 번에 30초까지만 듣고, 조용한 구간을 주면 없는 말을 지어낸다
export const RATE = 16_000;
const FRAME = RATE / 50; // 20ms
const MAX = 28 * 50; // 한 덩이 최대 28초
const GAP = 35; // 0.7초 넘게 조용하면 다른 구간
const PAD = 10; // 앞뒤 0.2초 여유 (첫소리·끝소리가 잘리지 않게)

/** 샘플 위치 [시작, 끝) */
export interface Span { start: number; end: number }

export function splitSpeech(pcm: Float32Array): Span[] {
  const n = Math.ceil(pcm.length / FRAME);
  const level = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    const to = Math.min(pcm.length, (i + 1) * FRAME);
    for (let j = i * FRAME; j < to; j++) sum += pcm[j] * pcm[j];
    level[i] = Math.sqrt(sum / (to - i * FRAME));
  }
  // 녹음마다 소리 크기·잡음이 달라 그 녹음의 조용한 정도와 큰 정도 사이에서 기준을 잡는다
  const sorted = Float32Array.from(level).sort();
  const at = (q: number) => sorted[Math.floor((n - 1) * q)] ?? 0;
  const loud = at(0.95);
  if (loud < 0.0005) return []; // 소리가 없는 파일
  const floor = Math.max(0.0004, Math.min(at(0.1) * 2, loud * 0.12));

  const talk: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (level[i] < floor) continue;
    const last = talk[talk.length - 1];
    if (last && i - last[1] <= GAP) last[1] = i + 1;
    else talk.push([i, i + 1]);
  }
  const out: [number, number][] = [];
  for (const [s, e] of talk) {
    if (e - s < 8) continue; // 0.16초보다 짧은 소리 (딸깍·기침)
    let a = Math.max(0, s - PAD);
    const end = Math.min(n, e + PAD);
    // 긴 구간은 뒤쪽 12초 안에서 가장 조용한 곳에서 끊는다 (낱말 가운데가 잘리지 않게)
    while (end - a > MAX) {
      let cut = a + MAX;
      let low = Infinity;
      for (let i = a + MAX - 600; i < a + MAX - 2; i++) {
        const v = level[i - 2] + level[i - 1] + level[i] + level[i + 1] + level[i + 2];
        if (v <= low) (low = v), (cut = i);
      }
      out.push([a, cut]);
      a = cut;
    }
    // 짧은 구간은 앞 구간과 함께 듣게 한다 — 문맥이 있어야 정확하고 빠르다
    const last = out[out.length - 1];
    if (last && end - last[0] <= MAX && a - last[1] <= 100) last[1] = end;
    else out.push([a, end]);
  }
  return out.map(([s, e]) => ({ start: s * FRAME, end: Math.min(pcm.length, e * FRAME) }));
}

/** 음성 모델이 같은 말을 끝없이 되풀이하는 실수를 줄인다: 3번 넘게 이어지면 한 번만 남긴다 */
export const tidyRepeats = (s: string) => s.replace(/(.{2,40}?)(?:\s*\1){3,}/g, '$1').replace(/\s+/g, ' ').trim();
