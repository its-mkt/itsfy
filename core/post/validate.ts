// Postfy 요청·응답 검사 (Node·Deno 공용)
import {
  type FactsRequest, type MainContent, type PostFacts, type ReadyType, type ReviseRequest, type Section, type SocialContent, type WriteRequest,
  BRANDS, NOTE_MAX, POST_TYPES, SOURCE_MAX, claudeSections, isReadyType,
} from '../../shared/post.ts';

const isStr = (v: unknown): v is string => typeof v === 'string';
const strs = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);

function checkFacts(f: PostFacts | undefined): string | null {
  if (!f || !Array.isArray(f.facts) || !Array.isArray(f.specs) || !Array.isArray(f.steps) || !Array.isArray(f.conflicts)) return '사실 자료가 비어 있습니다.';
  if (f.conflicts.length) return `서로 다른 값이 남아 있습니다 (${f.conflicts.length}건). 「자료에서 뽑은 값」에서 맞는 값을 정하세요.`;
  if (!f.facts.some((x) => x.value?.trim())) return '자료에서 뽑은 값이 없습니다. 「자료에서 뽑은 값」에 값을 넣으세요.';
  if (JSON.stringify(f).length > 200_000) return '사실 자료가 너무 깁니다.';
  return null;
}
const typeError = (t: unknown) => (isReadyType(t) ? null : '만들 수 없는 글 유형입니다.');
/** 함께 보낸 원본 자료와 브랜드 */
const checkExtra = (b: { sourceText?: string; brand?: string }) =>
  b.brand !== undefined && !Object.hasOwn(BRANDS, b.brand) ? '브랜드 값이 올바르지 않습니다.'
  : b.sourceText !== undefined && (!isStr(b.sourceText) || b.sourceText.length > SOURCE_MAX) ? `원본 자료가 너무 깁니다. ${SOURCE_MAX.toLocaleString()}자 이내로 줄이세요.` : null;

export function validateFactsRequest(b: FactsRequest): string | null {
  const e = typeError(b?.type);
  if (e) return e;
  if (!isStr(b.sourceText) || b.sourceText.trim().length < 30) return '원본 자료가 너무 짧습니다. 30자 이상 넣으세요.';
  if (b.sourceText.length > SOURCE_MAX) return `원본 자료가 너무 깁니다 (${b.sourceText.length.toLocaleString()}자). ${SOURCE_MAX.toLocaleString()}자 이내로 줄이세요.`;
  return null;
}
export function validateWriteRequest(b: WriteRequest): string | null {
  const e = typeError(b?.type) ?? checkFacts(b.facts) ?? checkExtra(b as { sourceText?: string; brand?: string });
  if (e) return e;
  if (b.part === 'main') return b.note !== undefined && (!isStr(b.note) || b.note.length > NOTE_MAX) ? `요청 사항은 ${NOTE_MAX}자 이내로 적으세요.` : null;
  if (b.part === 'social') return b.main && Array.isArray(b.main.sections) ? null : '본문이 없습니다. 본문을 먼저 만드세요.';
  return '요청 값이 올바르지 않습니다.';
}
export function validateReviseRequest(b: ReviseRequest): string | null {
  const e = typeError(b?.type) ?? checkFacts(b.facts) ?? checkExtra(b);
  if (e) return e;
  if (!claudeSections(b.type).some((s) => s.id === b.section?.id)) return '고칠 섹션 값이 올바르지 않습니다.';
  if (!isStr(b.note) || !b.note.trim() || b.note.length > NOTE_MAX) return `고칠 내용을 ${NOTE_MAX}자 이내로 적으세요.`;
  return null;
}

// ───── 응답 — 맞으면 정리한 값, 틀리면 이유(글자) ─────
type RawFacts = Omit<PostFacts, 'facts' | 'specs' | 'steps'> & { facts: Omit<PostFacts['facts'][number], 'source'>[]; specs: Omit<PostFacts['specs'][number], 'source'>[]; steps: Omit<PostFacts['steps'][number], 'source'>[] };

/** 필수 항목은 정해진 순서로 모두 있게 (없으면 빈 값), 같은 항목이 둘이면 뒤의 것은 「서로 다른 값」으로 */
export function readFacts(type: ReadyType, v: RawFacts): PostFacts | string {
  if (!v || !Array.isArray(v.facts) || !Array.isArray(v.specs) || !Array.isArray(v.steps)) return '사실 목록이 없음';
  const conflicts = strs(v.conflicts) ? v.conflicts.filter((c) => c.trim()) : [];
  const facts: PostFacts['facts'] = [];
  for (const r of POST_TYPES[type].required) {
    const same = v.facts.filter((f) => f.key === r.key);
    const first = same.find((f) => f.value?.trim()) ?? same[0];
    for (const o of same) if (o !== first && o.value?.trim() && o.value !== first?.value) conflicts.push(`${r.label}: ${first?.value} / ${o.value}`);
    facts.push({ key: r.key, label: r.label, value: first?.value?.trim() || null, quote: first?.quote ?? null, source: 'extracted' });
  }
  for (const f of v.facts) if (f.key === 'extra' && f.value?.trim()) facts.push({ key: 'extra', label: f.label || '기타', value: f.value.trim(), quote: f.quote ?? null, source: 'extracted' });
  return {
    productCategory: v.productCategory,
    facts,
    // 고객사 글이 아니면 사양·단계를 쓰지 않는다 (고칠 칸도 없다)
    specs: (POST_TYPES[type].customer ? v.specs : []).filter((s) => s.value?.trim()).map((s) => ({ ...s, source: 'extracted' })),
    steps: (POST_TYPES[type].customer ? v.steps : []).filter((s) => s.title?.trim() || s.detail?.trim()).map((s) => ({ ...s, source: 'extracted' })),
    conflicts,
  };
}

const tidy = (s: string) => s.replace(/<\/?[a-z][^>]*>/gi, '').replace(/\*\*/g, '').trim();
/** 표 — 줄마다 칸 수를 머리에 맞춘다. 쓸 것이 없으면 null */
function readTable(t: Section['table'] | undefined): Section['table'] {
  if (!t || !strs(t.headers) || !Array.isArray(t.rows) || t.headers.length < 2) return null;
  const headers = t.headers.map(tidy);
  const rows = t.rows.filter(strs).map((r) => headers.map((_, i) => tidy(r[i] ?? ''))).filter((r) => r.some(Boolean));
  return rows.length ? { headers, rows } : null;
}
export function readSection(id: string, s: Section | undefined, table = false): Section | string {
  if (!s || s.id !== id || !strs(s.paragraphs) || !Array.isArray(s.items)) return `섹션 ${id} 가 없음`;
  const out: Section = { id, heading: tidy(s.heading ?? ''), paragraphs: s.paragraphs.map(tidy).filter(Boolean), items: s.items.map((i) => ({ label: tidy(i.label ?? ''), text: tidy(i.text ?? '') })).filter((i) => i.text), table: table ? readTable(s.table) : null };
  return out.items.length || out.paragraphs.length || out.table ? out : `섹션 ${id} 가 비어 있음`;
}

export function readMain(type: ReadyType, v: MainContent): MainContent | string {
  if (!v || !Array.isArray(v.sections)) return '본문이 없음';
  const title = (t: string) => tidy(t ?? '').replace(/^(?:\[[^\]]*\]\s*)+/, '');
  const sections: Section[] = [];
  for (const d of claudeSections(type)) {
    const s = readSection(d.id, v.sections.find((x) => x.id === d.id), d.table);
    if (typeof s === 'string') {
      if (d.optional) continue; // 자료에 없는 내용
      return s;
    }
    const n = s.items.length;
    if (n < (d.min ?? 0) || n > (d.max ?? 99)) return `섹션 ${d.id} 의 items 가 ${n}개 (${d.min}~${d.max}개여야 함)`;
    sections.push({ ...s, heading: s.heading || d.heading });
  }
  if (!title(v.titleItket) || !title(v.titleBlog)) return '제목이 없음';
  return {
    titleItket: title(v.titleItket), titleBlog: title(v.titleBlog), summary: tidy(v.summary ?? ''), greeting: tidy(v.greeting ?? ''), closing: tidy(v.closing ?? ''), sections,
    hashtags: [...new Set((v.hashtags ?? []).map((h) => h.replace(/[#\s]/g, '')).filter(Boolean))],
  };
}

export function readSocial(type: ReadyType, v: SocialContent, sns = true): SocialContent | string {
  if (!v || (sns && !Array.isArray(v.cards))) return 'SNS 문구가 없음';
  const roles = sns ? POST_TYPES[type].cards : [];
  const digest = POST_TYPES[type].itket === 'digest' ? (v.digest ?? []).map(tidy).filter(Boolean) : [];
  if (POST_TYPES[type].itket === 'digest' && !digest.length) return '자료실 요약이 없음';
  if (sns && v.cards.length !== roles.length) return `카드가 ${v.cards.length}장 (${roles.length}장이어야 함)`;
  if (![...(sns ? [v.instagram, v.facebook] : []), v.noticeHeadline, v.noticeKeyword].every((t) => t?.trim())) return '빈 문구가 있음';
  const noTags = (s: string) => tidy(s).replace(/(?:^|\s)#[^\s#]+/g, '').trim();
  return {
    instagram: sns ? noTags(v.instagram) : '', facebook: sns ? noTags(v.facebook) : '', story: noTags(v.story ?? ''), digest,
    cards: (sns ? v.cards : []).map((c, i) => ({ role: roles[i], title: tidy(c.title ?? ''), lines: (c.lines ?? []).map(tidy).filter(Boolean) })),
    noticeHeadline: tidy(v.noticeHeadline), noticeKeyword: tidy(v.noticeKeyword),
  };
}
