// 글 하나를 만들고 고치는 규칙 (화면 상태와 상관없는 순수 함수)
import { type MainContent, type Post, type PostFacts, type PostImage, type ReadyType, type SocialContent, ESTIMATE_URL, POST_TYPES, channelsOf, factsForWriting, hashOf, mainHashOf, productOf, subjectOf } from '../../../shared/post';

export const now = () => new Date().toISOString();

const ALT: Record<PostImage['role'], string> = { thumb: '썸네일', product: '제품 사진', photo: '현장 사진' };
/** 새 이미지의 기본 설명 */
export const altFor = (product: string | null, role: PostImage['role'], list: PostImage[]) =>
  `${product ?? ''} ${ALT[role]}${role === 'photo' ? ` ${list.filter((x) => x.role === 'photo').length + 1}` : ''}`.trim();
const BARE_ALT = new RegExp(`^(${ALT.thumb}|${ALT.product}|${ALT.photo} \\d+)$`);
const NUMBERED_ALT = new RegExp(`(?:^|\\s)${ALT.photo} \\d+$`);
/** 제품 이름을 모를 때 저절로 붙인 설명인지 */
const isBareAlt = (alt: string) => BARE_ALT.test(alt);
/** 저절로 번호를 매긴 현장 사진 설명인지 */
export const isNumberedAlt = (alt: string) => NUMBERED_ALT.test(alt);

export function newPost(v: { type: ReadyType; sourceText: string; maskedCustomer: string | null; noCustomer: boolean; revealCustomer: boolean } & Partial<Pick<Post, 'images' | 'links' | 'brand' | 'consent' | 'channels'>>): Post {
  const at = now();
  return {
    id: crypto.randomUUID(), label: `${POST_TYPES[v.type].name} 새 글`, status: 'draft', facts: null, factsConfirmedAt: null, factsHash: null, main: null, social: null, mainHash: null, prevContent: null,
    images: [], channels: channelsOf(v.type, v.brand), nameCheck: null, overrides: [], approvedAt: null, approvedBy: null, createdBy: '', updatedBy: '', costUsd: 0, links: { product: '', estimate: ESTIMATE_URL }, published: {}, createdAt: at, updatedAt: at, ...v,
  };
}

/** 제품 링크 기본값 — 아이티켓 검색. 검색이 잘 되게 끝의 일반 명사는 뺀다 */
export const productLink = (product: string) => {
  const k = product.replace(/\s*(?:워크스테이션|서버|노트북|데스크탑|스토리지|외)\s*$/g, '').trim();
  return k ? `https://www.itket.com/goods/goods_search.php?keyword=${encodeURIComponent(k).replace(/%20/g, '+')}&recentCount=5` : '';
};

export function withFacts(p: Post, facts: PostFacts): Post {
  const product = subjectOf(facts);
  // 새 글에서 직접 넣은 제품 링크는 두고, 비었거나 저절로 넣은 것만 바꾼다
  const auto = POST_TYPES[p.type].link?.auto && (!p.links.product || p.links.product === productLink(productOf(p.facts) ?? ''));
  // 사진을 먼저 넣은 글은 제품 이름을 모른 채 설명을 붙였다 → 이제 이름을 넣는다
  const images = product ? p.images.map((x) => (isBareAlt(x.alt) ? { ...x, alt: `${product} ${x.alt}` } : x)) : p.images;
  return { ...p, facts, images, status: 'facts', factsConfirmedAt: null, label: product ? `${POST_TYPES[p.type].name} · ${product}` : p.label, links: { ...p.links, product: auto ? productLink(productOf(facts)) : p.links.product } };
}

export const withMain = (p: Post, main: MainContent): Post => ({
  ...p,
  prevContent: p.main ? { main: p.main, social: p.social, factsHash: p.factsHash, mainHash: p.mainHash } : p.prevContent,
  main,
  social: null,
  mainHash: null,
  factsHash: p.facts && hashOf(factsForWriting(p.facts)),
  overrides: [],
  status: 'generated',
});
export const withSocial = (p: Post, social: SocialContent): Post => ({ ...p, social, mainHash: mainHashOf(p.main) });

/** 직전 글과 맞바꾼다 — 한 번 더 누르면 다시 돌아온다 */
export function swapPrev(p: Post): Post {
  if (!p.prevContent || !p.main) return p;
  const { main, social, factsHash, mainHash } = p.prevContent;
  return { ...p, main, social, factsHash, mainHash, prevContent: { main: p.main, social: p.social, factsHash: p.factsHash, mainHash: p.mainHash } };
}
