// 글 하나를 만들고 고치는 규칙 (화면 상태와 상관없는 순수 함수)
import { type MainContent, type Post, type PostFacts, type ReadyType, type SocialContent, ESTIMATE_URL, POST_TYPES, factsForWriting, hashOf, productOf } from '../../../shared/post';

export const now = () => new Date().toISOString();

export function newPost(v: { type: ReadyType; sourceText: string; maskedCustomer: string | null; noCustomer: boolean; revealCustomer: boolean }): Post {
  const at = now();
  return {
    id: crypto.randomUUID(), label: `${POST_TYPES[v.type].name} 새 글`, status: 'draft', facts: null, factsConfirmedAt: null, factsHash: null, main: null, social: null, mainHash: null, prevContent: null,
    images: [], channels: POST_TYPES[v.type].channels, nameCheck: null, overrides: [], approvedAt: null, approvedBy: null, createdBy: '', updatedBy: '', costUsd: 0, links: { product: '', estimate: ESTIMATE_URL }, published: {}, createdAt: at, updatedAt: at, ...v,
  };
}

/** 제품 링크 기본값 — 아이티켓 검색. 검색이 잘 되게 끝의 일반 명사는 뺀다 */
export const productLink = (product: string) => {
  const k = product.replace(/\s*(?:워크스테이션|서버|노트북|데스크탑|스토리지|외)\s*$/g, '').trim();
  return k ? `https://www.itket.com/goods/goods_search.php?keyword=${encodeURIComponent(k).replace(/%20/g, '+')}&recentCount=5` : '';
};

export function withFacts(p: Post, facts: PostFacts): Post {
  const product = productOf(facts);
  return { ...p, facts, status: 'facts', factsConfirmedAt: null, label: product ? `${POST_TYPES[p.type].name} · ${product}` : p.label, links: { ...p.links, product: productLink(product) } };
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
export const withSocial = (p: Post, social: SocialContent): Post => ({ ...p, social, mainHash: hashOf(p.main) });

/** 직전 글과 맞바꾼다 — 한 번 더 누르면 다시 돌아온다 */
export function swapPrev(p: Post): Post {
  if (!p.prevContent || !p.main) return p;
  const { main, social, factsHash, mainHash } = p.prevContent;
  return { ...p, main, social, factsHash, mainHash, prevContent: { main: p.main, social: p.social, factsHash: p.factsHash, mainHash: p.mainHash } };
}
