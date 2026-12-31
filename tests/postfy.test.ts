import { describe, expect, it } from 'vitest';
import { type Post, type PostFacts, type ReadyType, POST_TYPES, claudeSections, factsForWriting, hashOf, quoteFound, unsupported } from '../shared/post';
import { PREV, checkPost, contentHash, factBlob, nameIn, settle, unknownNumbers } from '../shared/postCheck';
import { readFacts, readMain, readSocial, validateFactsRequest, validateWriteRequest } from '../core/post/validate';
import { mockMain, mockSocial } from '../server/postMock';
import { newPost, productLink, swapPrev, withFacts, withMain, withSocial } from '../src/postfy/lib/post';
import { renderItket } from '../src/postfy/lib/render/itket';
import { renderBlog } from '../src/postfy/lib/render/blog';
import { cardsJson, renderNotice, renderSocial } from '../src/postfy/lib/render/social';

const SRC = '설치일: 2026-12-17\n도입 장비: HP Z4 G5 워크스테이션\n수량: 3대\n구축 목적: 설계 업무\n그래픽: RTX PRO 4000 Blackwell D7 24GB GDDR7\n메모리: 128GB DDR5-4800\n장비 확인\n업종: 제조\n납품 장소: 김포';
const f = (key: string, label: string, value: string) => ({ key, label, value, quote: value, source: 'extracted' as const });
const factsOf = (type: ReadyType): PostFacts => ({
  productCategory: '워크스테이션',
  facts: type === 'case' ? [f('installDate', '설치일', '2026-12-17'), f('equipment', '도입 장비', 'HP Z4 G5 워크스테이션'), f('quantity', '수량', '3대'), f('purpose', '구축 목적', '설계 업무')]
    : [f('deliveryDate', '납품일', '2026-12-17'), f('industry', '업종', '제조'), f('place', '납품 장소', '김포'), f('product', '공급 제품', 'HP Z4 G5 워크스테이션'), f('quantity', '수량', '3대'), f('work', '주요 업무', '설계 업무')],
  specs: [{ group: 'HP Z4 G5', label: 'GPU', value: 'RTX PRO 4000 Blackwell D7 24GB GDDR7', quote: 'RTX PRO 4000 Blackwell D7 24GB GDDR7', source: 'extracted' }, { group: 'HP Z4 G5', label: '메모리', value: '128GB DDR5-4800', quote: '128GB DDR5-4800', source: 'extracted' }],
  steps: [{ title: '확인', detail: '장비 확인', quote: '장비 확인', source: 'extracted' }],
  conflicts: [],
});
function make(type: ReadyType = 'case'): Post {
  const facts = factsOf(type);
  let p = withFacts(newPost({ type, sourceText: SRC, maskedCustomer: '**엠', noCustomer: false, revealCustomer: false }), facts);
  p = withMain(p, mockMain({ part: 'main', type, facts }));
  p = withSocial(p, mockSocial({ part: 'social', type, facts, main: p.main! }));
  return { ...p, images: [{ url: 'https://a.com/t.jpg', alt: '썸네일', role: 'thumb' }, { url: 'https://a.com/1.jpg', alt: '사진 1', role: 'photo' }, { url: 'https://a.com/2.jpg', alt: '사진 2', role: 'photo' }] };
}
const NAMES = ['가나다엠'];
const codes = (p: Post, names = NAMES) => checkPost(p, { names }).map((x) => x.code);
const errors = (p: Post, names = NAMES) => checkPost(p, { names }).filter((x) => x.level === 'error');
const withText = (p: Post, text: string): Post => ({ ...p, main: { ...p.main!, closing: text }, mainHash: hashOf({ ...p.main!, closing: text }) });

describe('사실', () => {
  it('근거 문장은 공백을 무시하고 원자료에서 찾는다', () => {
    expect(quoteFound('도입장비:  HP Z4', SRC)).toBe(true);
    expect(quoteFound('HP Z8', SRC)).toBe(false);
    expect(quoteFound('', SRC)).toBe(false);
    const x = factsOf('case');
    expect(unsupported(x, SRC)).toEqual([]);
    x.facts[0].quote = '없는 문장';
    expect(unsupported(x, SRC)).toEqual(['설치일']);
    x.facts[0].source = 'user';
    expect(unsupported(x, SRC)).toEqual([]);
  });
  it('응답 정리 — 필수 항목 순서·빈 값·겹친 값', () => {
    const r = readFacts('case', { productCategory: '서버', facts: [{ key: 'quantity', label: 'x', value: '3대', quote: '3대' }, { key: 'quantity', label: 'x', value: '4대', quote: '4대' }], specs: [], steps: [], conflicts: [] });
    if (typeof r === 'string') throw new Error(r);
    expect(r.facts.map((x) => x.key)).toEqual(['installDate', 'equipment', 'quantity', 'purpose']);
    expect(r.facts[0].value).toBeNull();
    expect(r.conflicts).toEqual(['수량: 3대 / 4대']);
  });
  it('요청 검사', () => {
    expect(validateFactsRequest({ type: 'zzz' as never, sourceText: SRC })).toContain('유형');
    expect(validateFactsRequest({ type: 'case', sourceText: '짧음' })).toContain('짧습니다');
    expect(validateFactsRequest({ type: 'case', sourceText: 'a'.repeat(40_001) })).toContain('깁니다');
    expect(validateWriteRequest({ part: 'main', type: 'case', facts: { ...factsOf('case'), conflicts: ['x'] } })).toContain('서로 다른 값');
    expect(validateWriteRequest({ part: 'main', type: 'case', facts: factsOf('case') })).toBeNull();
  });
});

describe('응답 검사', () => {
  it('섹션을 정해진 순서로 놓고 태그·제목 분류를 뺀다', () => {
    const m = mockMain({ part: 'main', type: 'case', facts: factsOf('case') });
    const r = readMain('case', { ...m, titleItket: '[서버] <b>제목</b>', sections: [...m.sections].reverse(), hashtags: ['#가 나', '가나'] });
    if (typeof r === 'string') throw new Error(r);
    expect(r.sections.map((s) => s.id)).toEqual(claudeSections('case').map((s) => s.id));
    expect([r.titleItket, r.hashtags]).toEqual(['제목', ['가나']]);
  });
  it('섹션·항목 수·카드 수가 틀리면 이유', () => {
    const m = mockMain({ part: 'main', type: 'case', facts: factsOf('case') });
    expect(readMain('case', { ...m, sections: m.sections.slice(1) })).toContain('overview');
    expect(readMain('case', { ...m, sections: m.sections.map((s) => (s.id === 'faq' ? { ...s, items: s.items.slice(1) } : s)) })).toContain('faq');
    const s = mockSocial({ part: 'social', type: 'case', facts: factsOf('case'), main: m });
    expect(readSocial('case', { ...s, cards: s.cards.slice(1) })).toContain('카드');
    const ok = readSocial('case', { ...s, instagram: '본문\n#태그 #둘' });
    expect(typeof ok !== 'string' && ok.instagram).toBe('본문');
  });
});

describe.each(['case', 'supply'] as const)('아이티켓 HTML (%s)', (type) => {
  const p = make(type);
  const { html, title } = renderItket(p);
  it('태그 사이 공백·<style>·<script> 없음, 줄바꿈 없음', () => {
    expect(html).not.toMatch(/>\s+</);
    expect(html).not.toMatch(/\n|<style|<script/);
  });
  it('여닫는 태그가 맞는다', () => {
    const stack: string[] = [];
    for (const m of html.matchAll(/<(\/?)([a-z][a-z0-9]*)[^>]*>/g)) {
      if (['br', 'img'].includes(m[2])) continue;
      if (m[1]) expect(stack.pop()).toBe(m[2]);
      else stack.push(m[2]);
    }
    expect(stack).toEqual([]);
  });
  it('모든 섹션·스킨 class·분류 제목·가린 이름', () => {
    for (const s of POST_TYPES[type].sections) expect(html).toContain(s.id === 'cta' ? 'id="signoff"' : `id="${s.id}"`);
    expect(html.startsWith('<div class="build_img_hidden"><img src="https://a.com/t.jpg"')).toBe(true);
    expect(html.match(/class="build_img_wrap"/g)).toHaveLength(1);
    expect(title.startsWith('[워크스테이션] ')).toBe(true);
    expect(html).toContain('**엠');
    expect(html).not.toContain('{{');
  });
});

describe('렌더러', () => {
  it('이스케이프와 위험한 주소', () => {
    const p = make();
    p.main!.titleItket = '<img src=x onerror=alert(1)> & "따옴표"';
    p.main!.sections[0].items[0].text = '<script>1</script>';
    p.links.product = 'javascript:alert(1)';
    p.images[1].alt = '" onerror="x';
    for (const h of [renderItket(p).html, renderBlog(p).html]) {
      expect(h).not.toContain('<script>');
      expect(h).not.toContain('javascript:');
      expect(h).not.toMatch(/<img src=x|" onerror="/);
    }
    expect(renderItket(p).html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;따옴표&quot;');
  });
  it('사진이 없으면 사진 섹션·썸네일이 빠진다', () => {
    const { html } = renderItket({ ...make(), images: [] });
    expect(html).not.toMatch(/build_img|id="photos"/);
  });
  it('블로그는 정한 태그만, 표를 줄글로 바꿀 수 있다', () => {
    const p = make('supply');
    const b = renderBlog(p);
    expect(new Set([...b.html.matchAll(/<([a-z]+)/g)].map((m) => m[1]))).toEqual(new Set(['p', 'br', 'strong', 'table', 'tbody', 'tr', 'td', 'a', 'hr']));
    expect(b.title).toContain('[아이티스정보통신/구축사례] ');
    expect(b.text).toContain('[이미지: 현장 사진 2]');
    expect(b.tags.startsWith('#아이티스정보통신 #아이티켓 #itket ')).toBe(true);
    const t = renderBlog(p, { tableAsText: true });
    expect(t.html).not.toContain('<table');
    expect(t.html).toContain('<strong>업종</strong>: 제조');
  });
  it('SNS — 해시태그는 인스타 댓글·페이스북 끝에만', () => {
    const s = renderSocial(make());
    expect(s.instagram).not.toContain('#');
    expect(s.instagram).toContain('**엠이 선택한');
    expect(s.facebook).toContain('\n\n#아이티스정보통신');
    expect(JSON.parse(cardsJson(make())).cards).toHaveLength(6);
  });
  it('공지문 — 주소 없는 채널 줄은 뺀다', () => {
    const p = make();
    p.published = { itket: { url: 'https://itket.com/1', at: '' } };
    const n = renderNotice(p, '홍길동 대리');
    expect(n.text).toContain('마케팅팀 홍길동 대리입니다.');
    expect(n.text).toContain('▶ 아이티켓(구축사례) : https://itket.com/1');
    expect(n.text).not.toContain('▶ 인스타그램');
    expect(n.text).toContain('아이티켓, 네이버 블로그에 업로드하였습니다.');
    expect(n.missing).toEqual(['blog', 'instagram', 'facebook']);
  });
  it('제품 링크', () => expect(productLink('HP Z4 G5 워크스테이션')).toBe('https://www.itket.com/goods/goods_search.php?keyword=HP+Z4+G5&recentCount=5'));
});

describe('자동 점검', () => {
  it('예시 글은 오류가 없다', () => {
    expect(errors(make())).toEqual([]);
    expect(errors(make('supply'))).toEqual([]);
  });
  it('C01 실명 — 본문·이미지 주소(인코딩)·글 이름, 띄어 써도', () => {
    expect(codes(withText(make(), '가나 다엠에 납품'))).toContain('C01');
    const p = make();
    p.images[1].url = `https://a.com/${encodeURIComponent('가나다엠')}/1.jpg`;
    expect(errors(p).map((x) => x.where)).toEqual(['이미지 주소']);
    expect(codes({ ...make(), label: '가나다엠 글' })).toContain('C01');
  });
  it('C02 치환 표시 · C05 연락처 · C09 단정', () => {
    expect(codes(withText(make(), '담당자은(는) [삭제됨]')).filter((c) => c === 'C02')).toHaveLength(2);
    expect(codes(withText(make(), '문의 010-1234-5678'))).toContain('C05');
    expect(codes(withText(make(), '업계 최초로 성능이 향상되었습니다'))).toContain('C09');
    expect(codes(withText(make(), '속도 향상을 기대할 수 있습니다'))).not.toContain('C09');
  });
  it('C03 사실에 없는 숫자·모델명만', () => {
    const blob = factBlob(make());
    expect(unknownNumbers('2026년 12월 17일 HP Z4 G5 3대, Blackwell 24GB, 128 GB, DDR5, RTX PRO 4000', blob)).toEqual([]);
    expect(unknownNumbers('13대, 256GB, RTX 5090, Z8 G5', blob)).toEqual(['13대', '256GB', 'RTX 5090', 'Z8']);
    expect(unknownNumbers('4GB', blob)).toEqual(['4GB']); // 24GB 의 일부가 아니다
  });
  it('C01 은 저장·전송되는 사실 칸·게시 주소·직전 글도 본다', () => {
    const where = (p: Post) => checkPost(p, { names: NAMES }).filter((x) => x.code === 'C01').map((x) => x.where);
    const p = make();
    const facts = p.facts!;
    expect(where(p)).toEqual([]);
    expect(where({ ...p, facts: { ...facts, facts: facts.facts.map((x, i) => (i === 3 ? { ...x, value: '(주)가나다엠 설계' } : x)) } })).toEqual(['뽑은 값 「구축 목적」']);
    expect(where({ ...p, facts: { ...facts, specs: [{ ...facts.specs[0], group: '가나다엠' }] } })).toHaveLength(1);
    expect(where({ ...p, facts: { ...facts, steps: [{ ...facts.steps[0], detail: '가나 다엠 방문' }] } })).toHaveLength(1);
    expect(where({ ...p, published: { blog: { url: `https://a.com/${encodeURIComponent('가나다엠')}`, at: '' } } })).toEqual(['게시한 주소']);
    expect(where({ ...p, prevContent: { main: withText(p, '가나다엠').main!, social: null, factsHash: null, mainHash: null } })).toEqual([PREV]);
  });
  it('요청 글에 실명이 있는지', () => {
    expect(nameIn('㈜가나 다엠 강조', ['주식회사 가나다엠'])).toBe('주식회사 가나다엠');
    expect(nameIn('더 짧게', NAMES)).toBeNull();
    expect(nameIn('가', ['가'])).toBeNull(); // 한 글자는 아무 데나 걸린다
  });
  it('C03 은 「확인함」으로 넘기고 C01 은 넘기지 못한다', () => {
    const p = withText(make(), '256GB');
    expect(errors(p)).toHaveLength(1);
    expect(errors({ ...p, overrides: [{ code: 'C03', text: '256GB', by: '', at: '' }] })).toEqual([]);
    const q = withText(make(), '가나다엠');
    expect(errors({ ...q, overrides: [{ code: 'C01', text: '가나다엠', by: '', at: '' }] })).toHaveLength(1);
  });
  it('C04 섹션 · C07 주소 · C08 표기 · C11 길이 · C12 이미지', () => {
    const p = make();
    expect(codes({ ...p, main: { ...p.main!, sections: p.main!.sections.slice(1) } })).toContain('C04');
    expect(codes({ ...p, links: { ...p.links, product: 'http://a.com' } })).toContain('C07');
    expect(codes(withText(p, '좋은 Server 입니다'))).toContain('C08');
    expect(codes({ ...p, main: { ...p.main!, titleBlog: '가'.repeat(61) } })).toContain('C11');
    expect(codes({ ...p, images: [] })).toContain('C12');
  });
  it('C13 사실 · C15 사실이 바뀜', () => {
    const p = make();
    expect(codes({ ...p, facts: { ...p.facts!, conflicts: ['날짜'] } })).toContain('C13');
    expect(codes({ ...p, facts: { ...p.facts!, specs: [] } })).toContain('C15');
    expect(p.factsHash).toBe(hashOf(factsForWriting(p.facts!)));
  });
  it('C14 이름이 없으면 다시 확인 — 확인한 글이 그대로면 통과', () => {
    const p = make();
    expect(codes(p, [])).toContain('C14');
    const ok = { ...p, nameCheck: { at: '', contentHash: contentHash(p) } };
    expect(codes(ok, [])).not.toContain('C14');
    expect(codes(withText(ok, '바뀜'), [])).toContain('C14');
    expect(codes({ ...p, noCustomer: true }, [])).not.toContain('C14');
  });
});

describe('글 상태', () => {
  it('승인 뒤 글을 고치면 승인이 풀린다', () => {
    const p: Post = { ...make(), status: 'approved', approvedAt: 'x' };
    expect(settle(p, withText(p, '바뀜')).status).toBe('generated');
    expect(settle(p, { ...p, costUsd: 1 }).status).toBe('approved');
    // 게시 완료 = 승인한 글 + 모든 채널 주소
    const u = { url: 'https://a.com/1', at: '' };
    const all = { itket: u, blog: u, instagram: u, facebook: u };
    expect(settle(p, { ...p, published: { itket: u } }).status).toBe('approved');
    const done = settle(p, { ...p, published: all });
    expect(done.status).toBe('published');
    expect(settle(done, { ...done, published: { itket: u } }).status).toBe('approved');
    expect(settle(done, withText(done, '바뀜'))).toMatchObject({ status: 'generated', approvedAt: null, published: all });
    const no: Post = { ...make(), status: 'generated' };
    expect(settle(no, { ...no, published: all }).status).toBe('generated');
    expect(settle(no, { ...no, status: 'published' }).status).toBe('generated');
  });
  it('직전 글과 두 번 바꾸면 제자리', () => {
    const a = make();
    const b = withMain(a, { ...a.main!, titleItket: '둘째' });
    expect(swapPrev(b).main!.titleItket).toBe(a.main!.titleItket);
    expect(swapPrev(b).social).toEqual(a.social);
    expect(swapPrev(swapPrev(b)).main!.titleItket).toBe('둘째');
  });
});
