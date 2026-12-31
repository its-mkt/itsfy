// Postfy 화면·서버 공용 — 글의 데이터 모양과 유형 정의 (docs/postfy-plan.md 3·6절)
import type { BudgetInfo } from './ops.ts';
import { unstyle } from './richText.ts';

export type PostType = 'case' | 'supply' | 'tech' | 'product' | 'landing' | 'monthly' | 'event' | 'newsletter' | 'promo';
/** 만들 수 있는 유형 (규칙 파일 rules/postfy/<유형>.md 이 있어야 한다) */
export type ReadyType = PostType;
/** 프로모션을 하는 곳 — 올릴 게시판이 다르다 */
export type Brand = 'itket' | 'gstarcad' | 'compuzone';
export type PostStatus = 'draft' | 'facts' | 'generated' | 'review' | 'approved' | 'published';
export type ChannelId = 'itket' | 'cadkorea' | 'blog' | 'instagram' | 'facebook' | 'story';

/** 사실 하나. quote 는 원본 자료에 있는 문장 그대로 (코드가 실제로 있는지 대조한다) */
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
/** product = 유형마다 뜻이 다른 대표 링크 (제품·프로모션·랜딩페이지·뉴스레터), more = 본문에 함께 걸 다른 글·페이지 */
export interface PostLinks { product: string; estimate: string; more?: { label: string; url: string }[] }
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
  /** 원본 자료에 고객사 이름이 없다고 확인함 */
  noCustomer: boolean;
  /** 프로모션만 */
  brand?: Brand;
  /** 월례회의 — 이름이 나오는 직원에게 공개 동의를 받았는지 */
  consent?: boolean;
  /** 가린 원본 자료 */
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
/** 목록 한 줄 (본문·원본 자료 없음) */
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
  /** 자료에 없으면 빠져도 되는 섹션 */
  optional?: boolean;
  /** 비교표를 쓸 수 있는 섹션 */
  table?: boolean;
  /** 블로그에서 제목 아래에 표시할 사진 자리 */
  image?: string;
}
export interface TypeDef {
  name: string;
  /** 아이티켓 게시판·주간 집계 분류 이름 */
  board: string;
  blogTag: string;
  /** 탭 이름 아래에 보일 설명 */
  hint: string;
  /** 자료에서 뽑을 값. optional 은 비어도 알리지 않는다 */
  required: { key: string; label: string; optional?: boolean }[];
  sections: SectionDef[];
  cards: string[];
  /** 늘 올리는 곳. SNS(인스타그램·페이스북)는 sns 가 정한다 */
  channels: ChannelId[];
  /** always = 늘, ask = 요청이 있을 때만 */
  sns: 'always' | 'ask';
  /** 아이티켓에 올리는 꼴 — html 본문 전체 · digest 자료실 요약 · title 제목만 (본문은 통이미지) · null 올리지 않음 */
  itket: 'html' | 'digest' | 'title' | null;
  /** 고객사 글 — 이름을 받아 가리고, 뽑은 값(사양·작업 단계 포함)만으로 쓴다. 아니면 원본 자료를 함께 보고 쓴다 */
  customer: boolean;
  images: PostImage['role'][];
  /** 대표 링크 칸. auto = 비우면 제품 검색 주소 */
  link: { label: string; hint: string; need: boolean; auto?: boolean } | null;
  /** 견적문의 링크와 블로그 하단 고정 양식을 쓰는지. 아니면 「감사합니다.」로 끝낸다 */
  footer: boolean;
  /** 올리는 순서 */
  order: string;
  /** 원본 자료 칸의 안내 */
  source: string;
}

/** 번호 붙은 본문 — 앞의 need 개는 꼭 있어야 한다 */
const bodies = (need: number, image?: string): SectionDef[] => Array.from({ length: 6 }, (_, i) => ({ id: `body-${i + 1}`, heading: `본문 ${i + 1}`, en: '', by: 'claude', table: true, optional: i >= need, image }));
const INTRO: SectionDef = { id: 'intro', heading: '도입', en: '', by: 'claude' };
const ARTICLE = {
  sections: [INTRO, ...bodies(2)], cards: ['표지', '이런 고민', '핵심 1', '핵심 2', '핵심 3', '정리·문의'],
  sns: 'ask', customer: false, footer: true,
} satisfies Partial<TypeDef>;

const CASE = {
  channels: ['itket', 'blog'], sns: 'always', itket: 'html', customer: true, images: ['thumb', 'product', 'photo'], footer: true,
  link: { label: '제품 보러 가기 링크', hint: '아이티켓 제품 페이지 주소', need: true, auto: true },
  order: '팀 내부 확인 → 아이티켓 → 블로그 → 인스타그램·페이스북 → 공지',
} satisfies Partial<TypeDef>;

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
    ...CASE,
    hint: '기술지원팀이 장비를 설치하고 환경을 구성한 사례',
    source: '설치일, 장비 이름과 수량, 사양, 한 작업, 구축 목적 등을 붙여넣으세요.',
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
    ...CASE,
    hint: '영업본부가 제품을 납품하고 설치한 사례',
    source: '납품일, 업종, 납품 장소, 제품과 수량, 주요 업무 등을 붙여넣으세요.',
  },
  tech: {
    ...ARTICLE,
    name: '기술지원팀 자료', board: '기술자료', blogTag: '[아이티스정보통신/기술자료]', hint: '기술지원팀이 쓴 1차 자료를 블로그 글과 자료실 요약으로',
    required: [{ key: 'topic', label: '주제 키워드' }, { key: 'core', label: '핵심 내용' }, { key: 'product', label: '관련 제품', optional: true }],
    channels: ['blog', 'itket', 'story'], itket: 'digest', images: ['thumb'],
    link: { label: '제품 보러 가기 링크', hint: '아이티켓에서 파는 제품이면 넣으세요. 비워 두면 링크가 빠집니다', need: false },
    order: '블로그 → 기술지원팀 확인 → 아이티켓 자료실 → 인스타 스토리 → 공지',
    source: '기술지원팀이 쓴 1차 내용을 그대로 붙여넣으세요.',
  },
  product: {
    ...ARTICLE,
    name: '제품소개', board: '제품소개', blogTag: '[아이티스정보통신/제품소개]', hint: '제품이나 제품군의 특징과 고르는 기준을 소개',
    required: [{ key: 'topic', label: '주제 키워드' }, { key: 'product', label: '제품 이름' }, { key: 'core', label: '핵심 내용' }],
    channels: ['blog', 'itket', 'story'], itket: 'digest', images: ['thumb'],
    link: { label: '제품 보러 가기 링크', hint: '비워 두면 아이티켓 제품 검색 주소를 넣습니다', need: false, auto: true },
    order: '블로그 → 아이티켓 자료실 → 인스타 스토리 → 공지',
    source: '제품 특징, 사양, 비교할 모델, 추천 업무 등을 붙여넣으세요.',
  },
  monthly: {
    name: '월례회의', board: '기업소식', blogTag: '[아이티스정보통신/기업소식]', hint: '생일자 축하, 아이티스인상, 마무리 말씀',
    required: [{ key: 'month', label: '회의 월' }, { key: 'birthday', label: '생일자' }, { key: 'praise', label: '칭찬 우수자' }, { key: 'awards', label: '그 밖의 상', optional: true }, { key: 'talk', label: '마무리 말씀' }],
    sections: [
      INTRO,
      { id: 'birthday', heading: '생일자 축하', en: '', by: 'claude', optional: true, image: '생일자 축하' },
      { id: 'awards', heading: '훈훈한 아이티스인상', en: '', by: 'claude', optional: true, image: '시상' },
      { id: 'talk', heading: '마무리 말씀', en: '', by: 'claude', optional: true, image: '마무리 말씀' },
    ],
    cards: ['표지', '생일자 축하', '아이티스인상', '마무리 말씀'],
    channels: ['blog'], sns: 'ask', itket: null, customer: false, images: [], link: null, footer: false,
    order: '블로그 → (요청 시) SNS → 공지',
    source: '회의 월, 생일자, 칭찬 우수자와 까닭, 우수사원상 등 수상자, 마무리 말씀을 붙여넣으세요.',
  },
  newsletter: {
    name: '뉴스레터', board: '기업소식', blogTag: '[아이티스정보통신/기업소식]', hint: '발행한 뉴스레터를 섹션별로 소개',
    required: [{ key: 'month', label: '발행 월' }, { key: 'topic', label: '이번 호 핵심 주제' }],
    sections: [
      INTRO,
      { id: 'market', heading: 'MARKET INSIGHT', en: '', by: 'claude', image: 'MARKET INSIGHT' },
      { id: 'solution', heading: 'ITKET SOLUTION', en: '', by: 'claude', image: 'ITKET SOLUTION' },
      { id: 'success', heading: 'SUCCESS CASE', en: '', by: 'claude', optional: true, image: 'SUCCESS CASE' },
      { id: 'news', heading: 'ITKET NEWS', en: '', by: 'claude', optional: true, image: 'ITKET NEWS' },
    ],
    cards: ['표지', '핵심 요약', 'MARKET INSIGHT', 'ITKET SOLUTION', 'SUCCESS CASE', 'ITKET NEWS'],
    channels: ['itket', 'blog'], sns: 'always', itket: 'title', customer: false, images: [], footer: true,
    link: { label: '뉴스레터 보기 링크', hint: '아이티켓 뉴스레터 글 주소', need: false },
    order: '메일 발송 뒤 2주 안에: 아이티켓 → 블로그 → SNS → 공지',
    source: '이번 호 기획안이나 섹션별 문구(핵심 요약, MARKET INSIGHT, ITKET SOLUTION, SUCCESS CASE, ITKET NEWS)를 붙여넣으세요.',
  },
  event: {
    name: '행사·기업활동', board: '기업소식', blogTag: '[아이티스정보통신/기업소식]', hint: '세미나·전시회 참석, 기부·인증·수상',
    required: [{ key: 'eventName', label: '행사명' }, { key: 'eventDate', label: '일시' }, { key: 'place', label: '장소' }, { key: 'host', label: '주최', optional: true }],
    sections: [INTRO, ...bodies(1, '행사 사진')],
    cards: ['표지', '행사 소개', '주요 내용 1', '주요 내용 2', '마무리'],
    channels: ['blog'], sns: 'ask', itket: null, customer: false, images: [], link: null, footer: false,
    order: '블로그 → (요청 시) SNS → 공지',
    source: '행사 이름, 일시, 장소, 순서별 주제와 요약을 붙여넣으세요.',
  },
  landing: {
    ...ARTICLE,
    // 문서에 정해진 태그가 없어 제품소개로 둔다 (기획서 D10)
    name: '랜딩페이지·솔루션', board: '기업소식', blogTag: '[아이티스정보통신/제품소개]', hint: '새로 연 랜딩페이지와 솔루션 소개',
    required: [{ key: 'topic', label: '주제 키워드' }, { key: 'core', label: '핵심 내용' }],
    cards: ['단장 이미지'],
    channels: ['blog'], itket: null, images: [],
    link: { label: '랜딩페이지 링크', hint: '새로 연 페이지 주소', need: true },
    order: '블로그 → (요청 시) SNS → 공지',
    source: '페이지에 있는 문구와 솔루션 소개 자료를 붙여넣으세요.',
  },
  promo: {
    name: '프로모션', board: '프로모션', blogTag: '[아이티스정보통신/프로모션]', hint: '기간과 혜택이 있는 행사 안내',
    required: [{ key: 'promoName', label: '프로모션 이름' }, { key: 'periodStart', label: '시작일' }, { key: 'periodEnd', label: '종료일' }, { key: 'product', label: '대상 제품' }, { key: 'benefit', label: '혜택' }],
    sections: [
      INTRO,
      { id: 'offer', heading: '프로모션 소개', en: '', by: 'claude', table: true, image: '프로모션 제품' },
      { id: 'features', heading: '제품 특징', en: '', by: 'claude' },
      { id: 'ask', heading: '문의 방법', en: '', by: 'claude' },
    ],
    cards: ['단장 이미지'],
    channels: ['itket', 'blog'], sns: 'always', itket: 'title', customer: false, images: [], footer: true,
    link: { label: '프로모션 링크', hint: '아이티켓 프로모션 글이나 상품 목록 주소', need: true },
    order: '요청자 승인 → 게시판 → 블로그 → SNS → 공지. 시작 하루 전까지 준비하세요',
    source: '프로모션 이름, 기간, 대상 제품, 혜택, 조건, 문의 방법을 붙여넣으세요.',
  },
};
/** 새 글 탭과 목록 거르기 (마케팅팀 인수인계 문서 01-(1) 블로그 게시글 종류) */
export const GROUPS = [
  { id: 'case', name: '구축사례', types: ['case', 'supply'] },
  { id: 'tech', name: '기술자료', types: ['tech', 'product'] },
  { id: 'news', name: '기업소식', types: ['monthly', 'newsletter', 'event', 'landing'] },
  { id: 'promo', name: '프로모션', types: ['promo'] },
] as const satisfies { id: string; name: string; types: ReadyType[] }[];
export type GroupId = (typeof GROUPS)[number]['id'];
export const BRANDS: Record<Brand, string> = { itket: '아이티켓', gstarcad: '지스타캐드', compuzone: '컴퓨존' };

const SNS: ChannelId[] = ['instagram', 'facebook'];
export const wantsSns = (p: Pick<Post, 'channels'>) => p.channels.includes('instagram');
/** 올릴 채널 — 지스타캐드는 캐드코리아 공지사항, 컴퓨존은 우리 게시판에 올리지 않는다 */
export function channelsOf(type: ReadyType, brand?: Brand, sns = POST_TYPES[type].sns === 'always'): ChannelId[] {
  const base = POST_TYPES[type].channels.flatMap((c): ChannelId[] => (c !== 'itket' || !brand || brand === 'itket' ? [c] : brand === 'gstarcad' ? ['cadkorea'] : []));
  return [...base.filter((c) => c !== 'story'), ...(sns ? SNS : []), ...base.filter((c) => c === 'story')];
}
export const isReadyType = (t: unknown): t is ReadyType => typeof t === 'string' && Object.hasOwn(POST_TYPES, t);
export const claudeSections = (t: ReadyType) => POST_TYPES[t].sections.filter((s) => s.by === 'claude');

/** 아이티켓 구축사례 게시판의 분류 */
export const CATEGORIES = ['GPU서버', '서버', '워크스테이션', 'HP 데스크탑/노트북', '화상회의 솔루션', '네트워크/방화벽', '스토리지', 'UPS(기타)', '전자칠판(기타)', '플로터(기타)', '직접입력(기타)'];
/** 제목 앞에 붙일 분류 — (기타) 는 뺀다. 「직접입력」은 붙이지 않는다 */
export const categoryTag = (c: string) => {
  const n = c.replace(/\(기타\)$/, '').trim();
  return n && n !== '직접입력' ? `[${n}]` : '';
};

export const CHANNEL_NAME: Record<ChannelId, string> = { itket: '아이티켓', cadkorea: '캐드코리아', blog: '네이버 블로그', instagram: '인스타그램', facebook: '페이스북', story: '인스타 스토리' };
export const STATUS_NAME: Record<PostStatus, string> = { draft: '원본 자료', facts: '글 만들기 전', generated: '글 생성됨', review: '검토 중', approved: '승인', published: '게시 완료' };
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
/** 글 이름·안내에 쓸 대표 말 */
export const subjectOf = (f: PostFacts | null) => factOf(f, 'equipment', 'promoName', 'eventName', 'topic', 'month', 'product');
export const dateOf = (f: PostFacts | null) => factOf(f, 'installDate', 'deliveryDate');

/** 필수인데 값이 없는 것 (이름) — 글은 만들 수 있지만 그 내용은 빠진다 */
export function missingFacts(type: ReadyType, f: PostFacts): string[] {
  const out = POST_TYPES[type].required.filter((r) => !r.optional && !factOf(f, r.key)).map((r) => r.label);
  if (type === 'case' && !f.specs.length) out.push('사양');
  if (type === 'case' && !f.steps.length) out.push('작업 단계');
  return out;
}

const squash = (s: string) => s.replace(/\s+/g, '');
/** 근거 문장이 원본 자료에 실제로 있는지 (공백 무시) */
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
/** 본문 글자의 지문 — 서식만 바꾼 것은 같은 글로 본다 (SNS 문구를 다시 만들 까닭이 없다) */
export const mainHashOf = (m: MainContent | null) => hashOf(JSON.parse(unstyle(JSON.stringify(m))));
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
export interface FactsRequest { type: ReadyType; sourceText: string; brand?: Brand }
export interface WriteMainRequest { part: 'main'; type: ReadyType; facts: PostFacts; note?: string; brand?: Brand; /** 고객사 글이 아니면 함께 보낸다 (가린 글) */ sourceText?: string }
export interface WriteSocialRequest { part: 'social'; type: ReadyType; facts: PostFacts; main: MainContent; brand?: Brand; /** 인스타그램·페이스북·카드 문구도 쓸지 (없으면 쓴다) */ sns?: boolean }
export type WriteRequest = WriteMainRequest | WriteSocialRequest;
export interface ReviseRequest { type: ReadyType; facts: PostFacts; section: Section; note: string; brand?: Brand; sourceText?: string }
export interface PostHealth { ok: true; mock: boolean; hasKey: boolean; model: string; rulesAt: string | null; ruleCopies?: string[]; budget?: BudgetInfo }
