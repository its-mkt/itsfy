// Postfy 화면·서버 공용 — 글의 데이터 모양과 유형 정의 (docs/postfy-plan.md 3·6절)
import type { BudgetInfo } from './ops.ts';

export type PostType = 'case' | 'supply' | 'tech' | 'product' | 'landing' | 'monthly' | 'event' | 'newsletter' | 'promo';
/** 1단계에서 만들 수 있는 유형. 나머지는 3단계에서 규칙 파일과 함께 연다 */
export type ReadyType = 'case' | 'supply';
export type PostStatus = 'draft' | 'facts' | 'generated' | 'review' | 'approved' | 'published';
export type ChannelId = 'itket' | 'blog' | 'instagram' | 'facebook' | 'story';

/** 사실 하나. quote 는 원자료에 있는 문장 그대로 (코드가 실제로 있는지 대조한다) */
export interface Fact {
  key: string;
  label: string;
  value: string | null;
  quote: string | null;
  /** 사람이 고치거나 맞다고 확인하면 'user' */
  source: 'extracted' | 'user';
}
export interface SpecRow { group: string; label: string; value: string; quote: string | null; source: 'extracted' | 'user' }
export interface StepFact { title: string; detail: string; quote: string | null; source: 'extracted' | 'user' }
export interface PostFacts {
  productCategory: string;
  facts: Fact[];
  specs: SpecRow[];
  steps: StepFact[];
  /** 자료 안에서 서로 다른 값 (예: 날짜 두 개). 비어야 글을 만들 수 있다 */
  conflicts: string[];
}

export interface Section {
  id: string;
  heading: string;
  paragraphs: string[];
  items: { label: string; text: string }[];
  table: { headers: string[]; rows: string[][] } | null;
}
export interface MainContent {
  titleItket: string;
  titleBlog: string;
  summary: string;
  greeting: string;
  closing: string;
  sections: Section[];
  hashtags: string[];
}
export interface CardText { role: string; title: string; lines: string[] }
export interface SocialContent {
  instagram: string;
  facebook: string;
  story: string;
  cards: CardText[];
  digest: string[];
  noticeHeadline: string;
  noticeKeyword: string;
}
export interface PostImage { url: string; alt: string; role: 'thumb' | 'photo' | 'product' }
export interface PostLinks { product: string; estimate: string }
export interface PublishInfo { url: string; at: string }
/** by 는 서버가 채운다 (화면이 보낸 값은 쓰지 않음) */
export interface CheckOverride { code: string; text: string; by: string; at: string }

export interface Post {
  id: string;
  type: ReadyType;
  label: string;
  status: PostStatus;
  /** 글에 쓸 가린 이름. revealCustomer 면 실명 */
  maskedCustomer: string | null;
  /** 원자료에 고객사 이름이 없다고 확인함 */
  noCustomer: boolean;
  /** 가린 원자료 */
  sourceText: string;
  facts: PostFacts | null;
  factsConfirmedAt: string | null;
  /** 글을 만들 때 쓴 사실의 지문 — 사실을 고치면 달라져 「다시 생성 필요」 */
  factsHash: string | null;
  main: MainContent | null;
  social: SocialContent | null;
  /** SNS·카드 문구를 만들 때의 본문 지문 */
  mainHash: string | null;
  prevContent: { main: MainContent; social: SocialContent | null; factsHash: string | null; mainHash: string | null } | null;
  images: PostImage[];
  channels: ChannelId[];
  revealCustomer: boolean;
  nameCheck: { at: string; contentHash: string; by?: string } | null;
  overrides: CheckOverride[];
  approvedAt: string | null;
  approvedBy: string | null;
  costUsd: number;
  links: PostLinks;
  published: Partial<Record<ChannelId, PublishInfo>>;
  /** 만든 사람·마지막에 고친 사람 (이메일). 시각과 함께 서버가 정한다 */
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  /** 저장할 때 함께 보내 다른 사람이 먼저 고쳤는지 본다 */
  updatedAt: string;
}
/** 목록 한 줄 (본문·원자료 없음) */
export interface PostSummary extends Pick<Post, 'id' | 'type' | 'label' | 'status' | 'maskedCustomer' | 'costUsd' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'> { deletedAt: string | null }

export interface SectionDef {
  id: string;
  /** Claude 가 제목을 비웠을 때·코드가 채우는 섹션의 제목 */
  heading: string;
  /** 아이티켓 글 제목 옆 작은 영문 */
  en: string;
  /** code = 확인된 사실·고정 문구·이미지로 코드가 채운다 (Claude 에게 맡기지 않는다) */
  by: 'claude' | 'code';
  min?: number;
  max?: number;
}
export interface TypeDef {
  name: string;
  /** 아이티켓 게시판·주간 집계 분류 이름 */
  board: string;
  blogTag: string;
  required: { key: string; label: string }[];
  sections: SectionDef[];
  cards: string[];
  channels: ChannelId[];
}

export const POST_TYPES: Record<ReadyType, TypeDef> = {
  case: {
    name: '구축사례',
    board: '구축사례',
    blogTag: '[아이티스정보통신/구축사례]',
    required: [
      { key: 'installDate', label: '설치일' },
      { key: 'equipment', label: '도입 장비' },
      { key: 'quantity', label: '수량' },
      { key: 'purpose', label: '구축 목적' },
    ],
    sections: [
      { id: 'overview', heading: '구축 목적', en: 'OBJECTIVES', by: 'claude', min: 4, max: 6 },
      { id: 'specs', heading: '사용 장비 사양', en: 'HARDWARE SPECIFICATIONS', by: 'code' },
      { id: 'photos', heading: '현장 사진', en: 'INSTALLATION PHOTOS', by: 'code' },
      { id: 'steps', heading: '구축 및 작업 내용', en: 'WORK EXECUTION LOG', by: 'claude', min: 3, max: 5 },
      { id: 'benefits', heading: '기대 효과', en: 'EXPECTED BENEFITS', by: 'claude', min: 3, max: 4 },
      { id: 'faq', heading: '자주 묻는 질문', en: 'FAQ', by: 'claude', min: 3, max: 3 },
      { id: 'cta', heading: '견적문의', en: '', by: 'code' },
    ],
    cards: ['표지', '구축 목적', '제품 소개', '현장 스케치', '구축 과정·FAQ', '기대 효과'],
    channels: ['itket', 'blog', 'instagram', 'facebook'],
  },
  supply: {
    name: '납품·설치사례',
    board: '구축사례',
    blogTag: '[아이티스정보통신/구축사례]',
    required: [
      { key: 'deliveryDate', label: '납품일' },
      { key: 'industry', label: '업종' },
      { key: 'place', label: '납품 장소' },
      { key: 'product', label: '공급 제품' },
      { key: 'quantity', label: '수량' },
      { key: 'work', label: '주요 업무' },
    ],
    sections: [
      { id: 'client', heading: '납품한 고객사 안내', en: 'CLIENT INFORMATION', by: 'code' },
      { id: 'challenge', heading: '고객의 고민', en: 'CLIENT CHALLENGES', by: 'claude', min: 3, max: 5 },
      { id: 'proposal', heading: '아이티스정보통신의 제안', en: 'OUR SOLUTION', by: 'claude', min: 3, max: 4 },
      { id: 'photos', heading: '구축 현장 사진', en: 'INSTALLATION PHOTOS', by: 'code' },
      { id: 'benefits', heading: '납품 결과 및 기대 효과', en: 'EXPECTED BENEFITS', by: 'claude', min: 3, max: 4 },
      { id: 'support', heading: '아이티스정보통신만의 원스톱 기술지원', en: 'ONE-STOP SUPPORT', by: 'code' },
      { id: 'recommend', heading: '이런 고객에게 추천합니다', en: 'RECOMMENDED FOR', by: 'claude', min: 5, max: 7 },
      { id: 'inquiry', heading: '구매 및 맞춤 견적 문의', en: 'INQUIRY CHECKLIST', by: 'code' },
      { id: 'cta', heading: '견적문의', en: '', by: 'code' },
    ],
    cards: ['표지', '고객의 고민', '고객사 안내', '현장 스케치', '제안', '납품 결과', '추천 고객·문의'],
    channels: ['itket', 'blog', 'instagram', 'facebook'],
  },
};
export const isReadyType = (t: unknown): t is ReadyType => t === 'case' || t === 'supply';
export const claudeSections = (t: ReadyType) => POST_TYPES[t].sections.filter((s) => s.by === 'claude');

/** 아이티켓 구축사례 게시판의 분류 */
export const CATEGORIES = ['GPU서버', '서버', '워크스테이션', 'HP 데스크탑/노트북', '화상회의 솔루션', '네트워크/방화벽', '스토리지', 'UPS(기타)', '전자칠판(기타)', '플로터(기타)', '직접입력(기타)'];
/** 제목 앞에 붙일 분류 — (기타) 는 뺀다. 「직접입력」은 붙이지 않는다 */
export const categoryTag = (c: string) => {
  const n = c.replace(/\(기타\)$/, '').trim();
  return n && n !== '직접입력' ? `[${n}]` : '';
};

export const CHANNEL_NAME: Record<ChannelId, string> = { itket: '아이티켓', blog: '네이버 블로그', instagram: '인스타그램', facebook: '페이스북', story: '인스타 스토리' };
export const STATUS_NAME: Record<PostStatus, string> = { draft: '원자료', facts: '사실 확인', generated: '글 생성됨', review: '검토 중', approved: '승인', published: '게시 완료' };
export const FIXED_TAGS = ['아이티스정보통신', '아이티켓', 'itket'];
export const ESTIMATE_URL = 'https://www.itket.com/dbk/dbk_estimate_list.php?page=1&ptype=e';

export const SOURCE_MAX = 40_000;
export const NOTE_MAX = 1_000;

export const factOf = (f: PostFacts | null, ...keys: string[]) => {
  for (const k of keys) {
    const v = f?.facts.find((x) => x.key === k)?.value?.trim();
    if (v) return v;
  }
  return '';
};
export const productOf = (f: PostFacts | null) => factOf(f, 'equipment', 'product');
export const dateOf = (f: PostFacts | null) => factOf(f, 'installDate', 'deliveryDate');

/** 필수인데 값이 없는 것 (이름) — 글은 만들 수 있지만 그 내용은 빠진다 */
export function missingFacts(type: ReadyType, f: PostFacts): string[] {
  const out = POST_TYPES[type].required.filter((r) => !factOf(f, r.key)).map((r) => r.label);
  if (type === 'case' && !f.specs.length) out.push('사양');
  if (type === 'case' && !f.steps.length) out.push('작업 단계');
  return out;
}

const squash = (s: string) => s.replace(/\s+/g, '');
/** 근거 문장이 원자료에 실제로 있는지 (공백 무시) */
export const quoteFound = (quote: string | null, source: string) => !!quote && squash(quote).length > 0 && squash(source).includes(squash(quote));

/** 근거를 못 찾은 값 — 사람이 고치거나 「맞음」을 눌러야 넘어간다 */
export function unsupported(f: PostFacts, source: string): string[] {
  const bad = (v: { quote: string | null; source: string }) => v.source === 'extracted' && !quoteFound(v.quote, source);
  return [
    ...f.facts.filter((x) => x.value?.trim() && bad(x)).map((x) => x.label),
    ...f.specs.filter(bad).map((x) => `${x.group} ${x.label}`.trim()),
    ...f.steps.filter(bad).map((x) => x.title),
  ];
}

/** 키 순서를 맞춘다 — DB(jsonb)에 넣었다 꺼내면 순서가 바뀐다 */
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v);
/** 글·사실이 바뀌었는지 보는 짧은 지문 (보안용 아님). 키 순서와 상관없다 */
export const hashOf = (v: unknown) => hashText(JSON.stringify(sorted(v)));
export function hashText(s: string): string {
  let a = 0x811c9dc5;
  let b = 0x1b873593;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ s.charCodeAt(i), 0x85ebca6b) ^ (b >>> 13);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
/** Claude 에게 넘기는 사실만 (근거 문장·확인 여부가 바뀌어도 글을 다시 만들 필요는 없다) */
export const factsForWriting = (f: PostFacts) => ({
  category: f.productCategory,
  facts: f.facts.filter((x) => x.value?.trim()).map((x) => ({ label: x.label, value: x.value })),
  specs: f.specs.map(({ group, label, value }) => ({ group, label, value })),
  steps: f.steps.map(({ title, detail }) => ({ title, detail })),
});

// ───── 요청 ─────
export interface FactsRequest { type: ReadyType; sourceText: string }
export interface WriteMainRequest { part: 'main'; type: ReadyType; facts: PostFacts; note?: string }
export interface WriteSocialRequest { part: 'social'; type: ReadyType; facts: PostFacts; main: MainContent }
export type WriteRequest = WriteMainRequest | WriteSocialRequest;
export interface ReviseRequest { type: ReadyType; facts: PostFacts; section: Section; note: string }
export interface PostHealth { ok: true; mock: boolean; hasKey: boolean; model: string; rulesAt: string | null; budget?: BudgetInfo }
