// 고객사 자리 표시를 이름으로 바꾸고 조사를 맞춘다 (Claude 는 {{고객사}}은(는) 꼴로 쓴다 — rules/postfy/common.md)
import { TAG_SRC } from './richText.ts';

export const CUSTOMER = '{{고객사}}';

/** 마지막 글자의 받침: 0 없음 · 1 있음 · 2 ㄹ. 숫자·영문은 읽는 소리로 */
export function batchim(name: string): 0 | 1 | 2 {
  const c = name.replace(/[^가-힣A-Za-z0-9]/g, '').slice(-1);
  if (!c) return 0;
  if (/[가-힣]/.test(c)) {
    const n = (c.charCodeAt(0) - 0xac00) % 28;
    return n === 0 ? 0 : n === 8 ? 2 : 1;
  }
  if ('178LlRr'.includes(c)) return 2;
  return '036MmNn'.includes(c) ? 1 : 0;
}

const PAIRS: [with_: string, without: string][] = [
  ['은', '는'],
  ['이', '가'],
  ['을', '를'],
  ['과', '와'],
];

export function fillCustomer(text: string, name: string): string {
  const b = batchim(name);
  let s = text;
  for (const [y, n] of PAIRS) {
    const josa = b ? y : n;
    // 이름과 조사 사이에 서식 표시가 있으면(<b>{{고객사}}</b>은) 표시는 두고 조사만 바꾼다
    // 은(는) · 는(은) · (은)는 꼴과, 조사 하나만 붙여 쓴 꼴
    s = s.replace(new RegExp(`\\{\\{고객사\\}\\}((?:${TAG_SRC})*)(?:${y}\\(${n}\\)|${n}\\(${y}\\)|\\(${y}\\)${n}|\\(${n}\\)${y}|(?:${y}|${n})(?![가-힣]))`, 'g'), (_m, tags: string) => name + tags + josa);
  }
  s = s.replace(new RegExp(`\\{\\{고객사\\}\\}((?:${TAG_SRC})*)(?:\\(으\\)로|으로\\(로\\)|로\\(으로\\)|(?:으로|로)(?![가-힣]))`, 'g'), (_m, tags: string) => name + tags + (b === 1 ? '으로' : '로'));
  return s.split(CUSTOMER).join(name);
}

/** 글 안의 모든 글자에 적용 */
export function deepFill<T>(v: T, name: string): T {
  if (typeof v === 'string') return fillCustomer(v, name) as T;
  if (Array.isArray(v)) return v.map((x) => deepFill(x, name)) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deepFill(x, name)])) as T;
  return v;
}
