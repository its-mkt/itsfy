// 미리보기에서 붙이는 서식 — 글자 안에 정해 둔 표시만 적는다 (2026-12-31 사용자). HTML·style 은 저장하지 않고 모양은 렌더러가 만든다
// <b> 굵게 · <i> 기울임 · <u> 밑줄 · <s> 취소선 · <big>·<small> 크기 · <red>·<blue>·<green>·<gray> 글자색 · <a https://…> 링크
// 링크에 따옴표를 쓰지 않는 까닭: JSON 문자열째로도 표시를 뺄 수 있게
export const COLORS = ['red', 'blue', 'green', 'gray'] as const;
export type Color = (typeof COLORS)[number];
export type Size = 'big' | 'small';
const NAMES = `b|i|u|s|big|small|${COLORS.join('|')}`;
const URL_ = 'https:\\/\\/[^\\s<>"\'\\\\]+';
export const TAG_SRC = `<\\/?(?:${NAMES})>|<a ${URL_}>|<\\/a>`;
const TAG = new RegExp(TAG_SRC, 'g');
export const linkOk = (u: string) => new RegExp(`^${URL_}$`).test(u) && /^https:\/\/[^/]+\.[^/]+/.test(u);

/** 서식을 뺀 글자 — 점검하거나 글자만 쓸 때 (JSON 문자열도 된다) */
export const unstyle = (s: string) => s.replace(TAG, '');
/** 글에 건 링크 주소 */
export const linksIn = (s: string) => [...s.matchAll(new RegExp(`<a (${URL_})>`, 'g'))].map((m) => m[1]);

/** 표시를 태그로 바꾼다. 짝이 맞지 않는 표시는 버린다. text = 글자, open·close = 짝이 맞는 표시 */
export function mapStyle(s: string, text: (t: string) => string, tag: (name: string, url: string, close: boolean) => string): string {
  const parts = s.split(new RegExp(`(${TAG_SRC})`)); // 홀수 번째가 표시
  const name = (t: string) => /^<\/?([a-z]+)/.exec(t)![1];
  const keep = new Set<number>();
  const open: number[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    if (!parts[i].startsWith('</')) open.push(i);
    else {
      const at = open.findLastIndex((o) => name(parts[o]) === name(parts[i]));
      if (at < 0) continue;
      keep.add(open[at]).add(i);
      open.length = at; // 사이에 닫지 않은 표시는 버린다
    }
  }
  return parts.map((t, i) => (i % 2 ? (keep.has(i) ? tag(name(t), t.startsWith('<a ') ? t.slice(3, -1) : '', t.startsWith('</')) : '') : text(t))).join('');
}

/** 자리 표시({{고객사}}) 안에 끼어든 표시와 짝이 맞지 않는 표시를 뺀다 */
export const tidyStyle = (s: string) =>
  mapStyle(s.replace(new RegExp(`\\{(?:${TAG_SRC})*\\{[^{}]*\\}(?:${TAG_SRC})*\\}`, 'g'), unstyle), (t) => t, (n, u, close) => (close ? `</${n}>` : `<${n}${u && ` ${u}`}>`));

/** 한 글자 토막의 서식 */
export interface Style { a?: string; size?: Size; color?: Color; b?: boolean; i?: boolean; u?: boolean; s?: boolean }
export interface Run extends Style { text: string }
const ORDER = ['a', 'size', 'color', 'b', 'i', 'u', 's'] as const;

/** 토막들 → 표시를 붙인 글자. 같은 서식이 이어지면 한 번만 감싼다 */
export function runsText(runs: Run[], level = 0): string {
  const k = ORDER[level];
  if (!k) return runs.map((r) => r.text).join('');
  let out = '';
  for (let i = 0; i < runs.length; ) {
    let j = i + 1;
    while (j < runs.length && (runs[j][k] || '') === (runs[i][k] || '')) j++;
    const inner = runsText(runs.slice(i, j), level + 1);
    const v = runs[i][k];
    const tag = !v || !unstyle(inner).trim() ? '' : k === 'a' ? `a ${v}` : v === true ? k : String(v);
    out += tag ? `<${tag}>${inner}</${tag.split(' ')[0]}>` : inner;
    i = j;
  }
  return out;
}

/** from~to 글자의 서식을 바꾼다. 켜고 끄는 서식은 모두 켜져 있을 때만 끈다 */
export function applyStyle(runs: Run[], from: number, to: number, k: keyof Style, v?: string): Run[] {
  let at = 0;
  const cut = runs.flatMap((r) => {
    const [a, b] = [Math.min(Math.max(from - at, 0), r.text.length), Math.min(Math.max(to - at, 0), r.text.length)];
    at += r.text.length;
    return [{ r, t: r.text.slice(0, a), in: false }, { r, t: r.text.slice(a, b), in: true }, { r, t: r.text.slice(b), in: false }].filter((x) => x.t);
  });
  const toggle = k === 'b' || k === 'i' || k === 'u' || k === 's';
  const on = !cut.filter((x) => x.in && x.t.trim()).every((x) => x.r[k]);
  return cut.map((x) => ({ ...x.r, text: x.t, ...(x.in ? { [k]: toggle ? on : v } : {}) }));
}
