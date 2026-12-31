// MOCK=1 일 때 Postfy 예시 응답 — 원자료의 「이름: 값」 줄을 읽어 화면 흐름만 확인한다 (비용 없음, 글 품질과 무관)
import { type FactsRequest, type MainContent, type PostFacts, type ReviseRequest, type Section, type SocialContent, type WriteMainRequest, type WriteSocialRequest, POST_TYPES, claudeSections, dateOf, factOf, subjectOf } from '../shared/post.ts';

export function mockFacts({ type, sourceText }: FactsRequest): PostFacts {
  const lines = sourceText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const pairs = lines.map((l) => /^[-•*]?\s*([^:：]{1,20})[:：]\s*(.+)$/.exec(l)).filter((m) => !!m);
  const used = new Set<string>();
  const facts: PostFacts['facts'] = POST_TYPES[type].required.map(({ key, label }) => {
    const m = pairs.find((p) => p[1].replace(/\s/g, '').includes(label.replace(/\s/g, '')));
    if (m) used.add(m[0]);
    return { key, label, value: m?.[2] ?? null, quote: m?.[0] ?? null, source: 'extracted' };
  });
  const SPEC = /^(CPU|메모리|Memory|RAM|GPU|그래픽|SSD|HDD|Storage|저장장치|Power|전원|OS|운영체제)/i;
  const specs = !POST_TYPES[type].customer ? [] : pairs.filter((p) => SPEC.test(p[1])).map((p) => ({ group: '', label: p[1], value: p[2], quote: p[0], source: 'extracted' as const }));
  const steps = !POST_TYPES[type].customer ? [] : lines.filter((l) => /^\d+[.)]\s/.test(l)).map((l) => ({ title: l.replace(/^\d+[.)]\s*/, '').slice(0, 30), detail: l.replace(/^\d+[.)]\s*/, ''), quote: l, source: 'extracted' as const }));
  return { productCategory: '워크스테이션', facts, specs, steps, conflicts: [] };
}

export function mockMain({ type, facts }: WriteMainRequest): MainContent {
  const product = subjectOf(facts) || '도입 장비';
  if (!POST_TYPES[type].customer) return mockArticle(type, product);
  const sections: Section[] = claudeSections(type).map((d) => ({
    id: d.id,
    heading: d.heading,
    paragraphs: d.id === 'challenge' ? ['{{고객사}}은(는) 업무 환경에 맞는 장비를 찾고 있었습니다.'] : [],
    items:
      d.id === 'steps' && facts.steps.length >= 3
        ? facts.steps.slice(0, 5).map((s) => ({ label: s.title, text: s.detail }))
        : Array.from({ length: d.min ?? 3 }, (_, i) => ({ label: d.id === 'overview' || d.id === 'recommend' ? '' : `${d.heading} 예시`, text: `${product} ${d.heading} 예시 문장입니다 (${'가나다라마바사'[i]}).` })),
    table: null,
  }));
  return {
    titleItket: `${factOf(facts, 'purpose', 'work') || '업무 환경'}을 위한 ${product} 사례`, titleBlog: `${product} 사례 (예시)`, summary: `${product} 도입 사례입니다.`,
    greeting: `안녕하세요, 아이티스정보통신(주)입니다. 😊\n오늘은 {{고객사}}에 설치한 ${product} 사례를 소개합니다.`, closing: '궁금한 점은 언제든 문의해 주세요.', sections,
    hashtags: ['구축사례', '기업용장비', '견적문의', '워크스테이션', '설치사례', '기업IT', 'IT인프라'],
  };
}

/** 고객사가 없는 글 — 번호 본문은 셋까지, 표는 첫 본문에 */
function mockArticle(type: WriteMainRequest['type'], subject: string): MainContent {
  const sections: Section[] = claudeSections(type).filter((d) => !/^body-[4-6]$/.test(d.id)).map((d) => ({
    id: d.id, heading: d.id.startsWith('body-') ? `${subject} 살펴보기` : d.heading,
    paragraphs: [`${subject} ${d.heading} 예시 문단입니다. 설명을 먼저 줄글로 씁니다.`],
    items: d.id === 'intro' ? [] : ['가', '나'].map((x) => ({ label: `예시 ${x}`, text: `${d.heading} 예시 문장입니다.` })),
    table: d.id === 'body-1' || d.id === 'offer' ? { headers: ['구분', '내용', '비고'], rows: [['첫째', '예시 내용', '예시'], ['둘째', '예시 내용', '예시']] } : null,
  }));
  return {
    titleItket: `${subject} 안내`, titleBlog: `${subject} 정리 (예시)`, summary: `${subject} 글입니다.`, greeting: '안녕하세요, 아이티스정보통신(주)입니다. 😊\n오늘도 찾아 주셔서 고맙습니다.', closing: '📌 도움이 필요하면 언제든 문의해 주세요.', sections,
    hashtags: ['기업IT', '업무환경', 'IT인프라', '기업용장비', '기술지원', '견적문의', '블로그'],
  };
}

export function mockSocial({ type, facts, sns = true }: WriteSocialRequest): SocialContent {
  const product = subjectOf(facts) || '도입 장비';
  if (!POST_TYPES[type].customer)
    return {
      instagram: sns ? `${product} 소식입니다.\n자세한 내용은 프로필 링크에서!` : '', facebook: sns ? `${product} 글을 블로그에 정리했습니다.` : '', story: `${product} 보러 가기`,
      cards: sns ? POST_TYPES[type].cards.map((role) => ({ role, title: role, lines: [product.slice(0, 28)] })) : [],
      digest: POST_TYPES[type].itket === 'digest' ? Array.from({ length: 3 }, () => `${product} 요약 예시 문단입니다. `.repeat(12).slice(0, 190).trim()) : [],
      noticeHeadline: `${product}을 소개하는 글을`, noticeKeyword: product.slice(0, 20),
    };
  return {
    instagram: `${product} 사례를 소개합니다.\n{{고객사}}이(가) 선택한 장비를 확인해 보세요.\n자세한 내용은 프로필 링크에서!`, facebook: `${product} 사례를 블로그에 정리했습니다.`, story: `${product} 사례 보러 가기`,
    cards: POST_TYPES[type].cards.map((role) => ({ role, title: role, lines: [product.slice(0, 28), dateOf(facts).slice(0, 28)].filter(Boolean) })), digest: [],
    noticeHeadline: `${product} 사례를 소개하는 글을`, noticeKeyword: product.slice(0, 20),
  };
}

export const mockRevise = ({ section, note }: ReviseRequest): Section => ({ ...section, paragraphs: [...section.paragraphs, `(예시) 요청 반영: ${note}`] });
