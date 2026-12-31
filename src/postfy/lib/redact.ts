// 원자료에서 고객사 실명·연락처를 가린다 — 브라우저 안에서만 하고, 가린 글만 저장·전송한다 (docs/postfy-plan.md 4절)
import { CUSTOMER } from '../../../shared/josa';

const CORP = '(?:\\(\\s*주\\s*\\)|㈜|주식회사|\\(\\s*유\\s*\\)|유한회사)';
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 법인 표기·공백을 뺀 이름 */
export const coreName = (name: string) => name.replace(new RegExp(CORP, 'g'), '').replace(/\s+/g, '');

/** 3자 이하는 끝 1자, 4자 이상은 끝 2자만 남긴다: 가나다 → **다 */
export function maskName(name: string): string {
  const c = [...coreName(name)];
  if (!c.length) return '';
  if (c.length === 1) return '*';
  const keep = c.length <= 3 ? 1 : 2;
  return '*'.repeat(c.length - keep) + c.slice(-keep).join('');
}

export interface NameHit { start: number; end: number; text: string }

/** 이름이 나오는 자리 — 법인 표기가 붙은 꼴, 글자 사이를 띄어 쓴 꼴까지. 겹치면 앞·긴 것 */
export function findNames(text: string, names: string[]): NameHit[] {
  const hits: NameHit[] = [];
  for (const n of names) {
    const core = [...coreName(n)];
    if (!core.length) continue;
    const re = new RegExp(`(?:${CORP}\\s*)?${core.map(escRe).join('\\s*')}(?:\\s*${CORP})?`, 'gi');
    for (const m of text.matchAll(re)) hits.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  }
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: NameHit[] = [];
  for (const h of hits) if (!out.length || h.start >= out[out.length - 1].end) out.push(h);
  return out;
}

const CONTACTS: RegExp[] = [
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  /(?<!\d)\d{6}-[1-8]\d{6}(?!\d)/g, // 주민등록번호
  /(?<![\d-])\d{3}-\d{2}-\d{5}(?![\d-])/g, // 사업자번호
  /(?<![\d-])(?:\+82[-.\s]?|0)1[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?![\d-])/g,
  /(?<![\d-])0(?:2|[3-6]\d|70|50\d?)[)\-.\s]\s?\d{3,4}[-.\s]\d{4}(?![\d-])/g,
  /(?<![\d-])1[568]\d{2}-\d{4}(?![\d-])/g,
];


/** 연락처 자리 — 원문에서 먼저 찾는다 (이름을 먼저 바꾸면 a@회사.co.kr 이 이메일 꼴이 아니게 되어 남는다) */
function contactSpans(text: string): NameHit[] {
  const all = CONTACTS.flatMap((re) => [...text.matchAll(re)].map((m) => ({ start: m.index, end: m.index + m[0].length, text: m[0] })));
  all.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: NameHit[] = [];
  for (const c of all) if (!out.length || c.start >= out[out.length - 1].end) out.push(c);
  return out;
}

/** keep = 가리지 않기로 되돌린 자리(NameHit.start) */
export function redact(text: string, names: string[], keep: ReadonlySet<number> = new Set()): { text: string; hits: NameHit[]; contacts: number } {
  const contacts = contactSpans(text);
  const hits = findNames(text, names).filter((h) => !contacts.some((c) => h.start < c.end && c.start < h.end));
  let out = '';
  let at = 0;
  for (const h of [...contacts.map((c) => ({ ...c, to: '[삭제됨]' })), ...hits.filter((x) => !keep.has(x.start)).map((x) => ({ ...x, to: CUSTOMER }))].sort((a, b) => a.start - b.start)) {
    out += text.slice(at, h.start) + h.to;
    at = h.end;
  }
  return { text: out + text.slice(at), hits, contacts: contacts.length };
}
