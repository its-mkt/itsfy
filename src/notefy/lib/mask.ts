// 이름·연락처를 번호로 가려 보내고, 받은 문서에서는 원래 말로 되돌린다 — 둘 다 이 브라우저 안에서만 한다
import { CUSTOMER, fillCustomer } from '../../../shared/josa';
import { coreName, redact } from '../../postfy/lib/redact';

export const namesOf = (s: string) => [...new Set(s.split(/[,\n]/).map((n) => n.trim()).filter((n) => coreName(n)))];

/** 가린 표시 → 원래 말 */
export type Hidden = Map<string, string>;

export function maskTexts(texts: string[], names: string[]): { texts: string[]; hidden: Hidden } {
  const hidden: Hidden = new Map();
  const seen = new Map<string, string>();
  const token = (kind: '이름' | '연락처', text: string) => {
    const key = kind + coreName(text).toLowerCase();
    let t = seen.get(key);
    if (!t) {
      t = `{{${kind}${[...hidden.keys()].filter((k) => k.startsWith(`{{${kind}`)).length + 1}}}`;
      seen.set(key, t);
      hidden.set(t, text);
    }
    return t;
  };
  const out = texts.map((text) => {
    const { hits, contacts } = redact(text, names);
    let s = '';
    let at = 0;
    for (const h of [...hits.map((x) => ({ ...x, kind: '이름' as const })), ...contacts.map((x) => ({ ...x, kind: '연락처' as const }))].sort((a, b) => a.start - b.start)) {
      s += text.slice(at, h.start) + token(h.kind, h.text);
      at = h.end;
    }
    return s + text.slice(at);
  });
  return { texts: out, hidden };
}

/** 안에 든 모든 글자를 같은 번호로 가린다 (보고서처럼 겹겹이 든 값) */
export function maskDeep<T>(v: T, names: string[]): { value: T; hidden: Hidden } {
  const all: string[] = [];
  const walk = (x: unknown, f: (s: string) => string): unknown =>
    typeof x === 'string' ? f(x) : Array.isArray(x) ? x.map((y) => walk(y, f)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walk(y, f)])) : x;
  walk(v, (s) => (all.push(s), s));
  const { texts, hidden } = maskTexts(all, names);
  let i = 0;
  return { value: walk(v, () => texts[i++]) as T, hidden };
}

/** 문서 안의 모든 글자에서 가린 표시를 되돌리고 조사를 맞춘다 */
export function unmask<T>(v: T, hidden: Hidden): T {
  if (typeof v === 'string') return [...hidden].reduce((s, [t, name]) => (s.includes(t) ? fillCustomer(s.split(t).join(CUSTOMER), name) : s), v as string) as T;
  if (Array.isArray(v)) return v.map((x) => unmask(x, hidden)) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unmask(x, hidden)])) as T;
  return v;
}
