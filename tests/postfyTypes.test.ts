import { describe, expect, it } from 'vitest';
import { type Brand, type Post, type ReadyType, BRANDS, GROUPS, POST_TYPES, channelsOf, claudeSections } from '../shared/post';
import { fillCustomer } from '../shared/josa';
import { allPosted, checkPost } from '../shared/postCheck';
import { factsMessages, reviseMessages, writeMessages } from '../core/post/prompt';
import { mainSchema, socialSchema } from '../core/post/schema';
import { readFacts, readMain, readSocial, validateFactsRequest, validateWriteRequest } from '../core/post/validate';
import { restStore } from '../core/post/store';
import { mockFacts, mockMain, mockSocial } from '../server/postMock';
import { newPost, withFacts, withMain, withSocial } from '../src/postfy/lib/post';
import { folderOf } from '../src/postfy/lib/photos';
import { editMark, readAt, shiftPath, writeAt } from '../src/postfy/lib/inline';
import { renderBlog } from '../src/postfy/lib/render/blog';
import { renderDigest } from '../src/postfy/lib/render/digest';
import { renderItket } from '../src/postfy/lib/render/itket';
import { renderNotice } from '../src/postfy/lib/render/social';

const SRC: Record<ReadyType, string> = {
  case: '설치일: 2026-12-17\n도입 장비: HP Z4 G5 워크스테이션\n수량: 3대\n구축 목적: 설계 업무', supply: '납품일: 2026-12-17\n업종: 제조\n납품 장소: 연구소\n제품: HP Z4 G5\n수량: 3대\n주요 업무: 설계',
  tech: '주제 키워드: NAS 백업 설정\n핵심 내용: 예약 백업과 버전 관리\n관련 제품: 예시 NAS 420', product: '주제 키워드: 소형 워크스테이션\n제품 이름: 예시 Z2\n핵심 내용: 작은 크기와 확장성',
  monthly: '회의 월: 2026년 12월\n생일자: 가나다 사원\n칭찬 우수자: 라마바 대리\n마무리 말씀: 올해도 수고하셨습니다', newsletter: '발행 월: 2026년 12월\n이번 호 핵심 주제: AI 워크스테이션',
  event: '행사명: 예시 세미나\n일시: 2026-12-10\n장소: 예시 센터', landing: '주제 키워드: 예시 솔루션\n핵심 내용: 구성과 활용 분야를 소개',
  promo: '프로모션 이름: 연말 예시 프로모션\n시작일: 2026-12-01\n종료일: 2027-01-31\n대상 제품: 예시 노트북\n혜택: 10% 할인',
};
const LINK = 'https://www.itket.com/a';
function make(type: ReadyType, o: { brand?: Brand; sns?: boolean } = {}): Post {
  const facts = mockFacts({ type, sourceText: SRC[type] });
  const sns = o.sns ?? POST_TYPES[type].sns === 'always';
  let p = newPost({ type, sourceText: SRC[type], maskedCustomer: null, noCustomer: true, revealCustomer: false, consent: type === 'monthly' ? true : undefined, brand: o.brand, channels: channelsOf(type, o.brand, sns), links: { product: LINK, estimate: 'https://www.itket.com/e' } });
  p = withFacts(p, facts);
  const main = readMain(type, mockMain({ part: 'main', type, facts }));
  if (typeof main === 'string') throw new Error(main);
  const social = readSocial(type, mockSocial({ part: 'social', type, facts, main, sns }), sns);
  if (typeof social === 'string') throw new Error(social);
  return withSocial(withMain(p, main), social);
}
const errs = (p: Post, today = '2026-12-31') => checkPost(p, { names: [], today }).filter((f) => f.level === 'error').map((f) => `${f.code} ${f.where} ${f.text}`);
const ALL = Object.keys(POST_TYPES) as ReadyType[];

describe('유형', () => {
  it('네 묶음에 모든 유형이 한 번씩', () => expect(GROUPS.flatMap((g) => [...g.types]).sort()).toEqual([...ALL].sort()));
  it.each(ALL)('%s — 뽑기·쓰기·점검까지 오류 없이', (type) => expect(errs(make(type))).toEqual([]));
  it('채널은 유형과 브랜드가 정한다', () => {
    expect(channelsOf('tech')).toEqual(['blog', 'itket', 'story']);
    expect(channelsOf('tech', undefined, true)).toEqual(['blog', 'itket', 'instagram', 'facebook', 'story']);
    expect(channelsOf('promo', 'itket')).toEqual(['itket', 'blog', 'instagram', 'facebook']);
    expect(channelsOf('promo', 'gstarcad')[0]).toBe('cadkorea');
    expect(channelsOf('promo', 'compuzone')).toEqual(['blog', 'instagram', 'facebook']);
    expect(channelsOf('monthly')).toEqual(['blog']);
  });
  it('스토리는 주소가 없어도 게시 완료', () => expect(allPosted({ channels: channelsOf('tech'), published: { blog: { url: LINK, at: '' }, itket: { url: LINK, at: '' } } })).toBe(true));
});

describe('Claude 에게 보내는 글', () => {
  it('고객사 글은 뽑은 값만, 다른 글은 원본 자료도', () => {
    const facts = mockFacts({ type: 'tech', sourceText: SRC.tech });
    const rules = { common: '', type: '' };
    expect(JSON.stringify(writeMessages({ part: 'main', type: 'tech', facts, sourceText: '원본 표시' }, rules).messages)).toContain('원본 표시');
    expect(JSON.stringify(writeMessages({ part: 'main', type: 'case', facts, sourceText: '원본 표시' }, rules).messages)).not.toContain('원본 표시');
    const m = JSON.stringify(writeMessages({ part: 'main', type: 'promo', facts, brand: 'gstarcad' }, rules).messages);
    expect(m).toContain(BRANDS.gstarcad);
    expect(JSON.stringify(reviseMessages({ type: 'tech', facts, section: { id: 'body-1', heading: '가', paragraphs: ['<b>굵게</b> 글'], items: [], table: null }, note: '짧게' }, rules).messages)).not.toContain('<b>');
  });
  it('사람 이름은 월례회의만 옮긴다', () => {
    const sys = (type: ReadyType) => JSON.stringify(factsMessages({ type, sourceText: SRC[type] }).system);
    expect(sys('monthly')).toContain('이름과 직급');
    for (const t of ALL.filter((x) => x !== 'monthly')) expect(sys(t)).toContain('사람 이름과 연락처는 어디에도 옮기지 않는다');
  });
  it('SNS 를 안 올리면 그 문구를 묻지 않는다', () => {
    const keys = (t: ReadyType, sns: boolean) => Object.keys((socialSchema(t, sns) as { properties: object }).properties);
    expect(keys('tech', false)).toEqual(['digest', 'story', 'noticeHeadline', 'noticeKeyword']);
    expect(keys('case', true)).toContain('cards');
    expect(JSON.stringify(mainSchema('tech'))).toContain('headers');
    expect(JSON.stringify(mainSchema('case'))).not.toContain('headers');
  });
  it('요청 검사', () => {
    expect(validateFactsRequest({ type: 'toString' as never, sourceText: SRC.tech })).toContain('유형');
    const facts = mockFacts({ type: 'promo', sourceText: SRC.promo });
    expect(validateWriteRequest({ part: 'main', type: 'promo', facts, brand: 'x' as never })).toContain('브랜드');
    expect(validateWriteRequest({ part: 'main', type: 'promo', facts, sourceText: 'a'.repeat(40_001) })).toContain('너무 깁니다');
  });
});

describe('응답 정리', () => {
  const facts = mockFacts({ type: 'tech', sourceText: SRC.tech });
  const raw = mockMain({ part: 'main', type: 'tech', facts });
  it('자료에 없는 섹션은 빠지고, 꼭 있어야 할 섹션이 없으면 다시', () => {
    expect(claudeSections('tech').length).toBe(7);
    expect((readMain('tech', { ...raw, sections: raw.sections.slice(0, 3) }) as { sections: unknown[] }).sections).toHaveLength(3);
    expect(readMain('tech', { ...raw, sections: raw.sections.slice(0, 2) })).toContain('body-2');
  });
  it('표는 칸 수를 맞추고 태그를 뺀다', () => {
    const s = { ...raw.sections[1], table: { headers: ['가', '나'], rows: [['<b>1</b>'], ['', ''], ['2', '3', '4']] } };
    const m = readMain('tech', { ...raw, sections: raw.sections.map((x) => (x.id === 'body-1' ? s : x)) });
    expect(typeof m !== 'string' && m.sections[1].table?.rows).toEqual([['1', ''], ['2', '3']]);
  });
  it('자료실 요약이 없으면 다시', () => {
    const v = mockSocial({ part: 'social', type: 'tech', facts, main: raw, sns: false });
    expect(readSocial('tech', { ...v, digest: [] }, false)).toContain('요약');
  });
});

describe('점검', () => {
  it('프로모션 기간', () => {
    const p = make('promo');
    expect(errs(p, '2027-02-01').some((e) => e.startsWith('C06'))).toBe(true);
    const none = { ...p, facts: { ...p.facts!, facts: p.facts!.facts.map((f) => (f.key === 'periodEnd' ? { ...f, value: null } : f)) } };
    expect(errs(none).some((e) => e.startsWith('C06'))).toBe(true);
  });
  it('월례회의는 동의가 있어야', () => expect(errs({ ...make('monthly'), consent: false })).toEqual(['C16 직원 이름 consent']));
  it('필요한 링크가 없으면', () => {
    expect(errs({ ...make('landing'), links: { product: '', estimate: LINK } }).some((e) => e.startsWith('C07'))).toBe(true);
    expect(errs({ ...make('tech'), links: { product: '', estimate: LINK } })).toEqual([]);
  });
  it('SNS 를 나중에 켜면 문구가 없다고 알린다', () => expect(errs({ ...make('event'), channels: channelsOf('event', undefined, true) })).toEqual(['C04 SNS sns']));
  it('가린 이름이 있는 글은 고객사 글이 아니어도 다시 열면 이름을 받는다', () => {
    const p = { ...make('tech'), sourceText: `${SRC.tech}\n{{고객사}} 문의` };
    expect(errs(p).some((e) => e.startsWith('C14'))).toBe(true);
    expect(checkPost(p, { names: ['가나다라'] }).some((f) => f.code === 'C14')).toBe(false);
  });
  it('쓰지 않는 칸은 막지 않지만 실명은 본다', () => {
    const p = make('event');
    const q = { ...p, mainHash: null, main: { ...p.main!, titleItket: '가나다라 010-1234-5678', summary: '확인 필요' } };
    expect(errs(q)).toEqual([]);
    expect(checkPost(q, { names: ['가나다라'] }).some((f) => f.code === 'C01')).toBe(true);
  });
  it('프로모션은 뽑은 값에 없는 숫자를 알린다', () => {
    const p = make('promo');
    const q = { ...p, sourceText: `${SRC.promo}\n지난 행사는 30% 할인`, mainHash: null, main: { ...p.main!, closing: '30% 할인' } };
    expect(checkPost(q, { names: [], today: '2026-12-31' }).find((f) => f.text === '30%')?.level).toBe('warn');
  });
  it('원본 자료에 없는 숫자는 잡는다', () => {
    const p = make('tech');
    expect(errs({ ...p, main: { ...p.main!, closing: '용량은 512GB 입니다.' }, mainHash: null }).some((e) => e.includes('512GB'))).toBe(true);
  });
  it('본문에 건 링크 주소의 실명도 잡는다', () => {
    const p = make('tech');
    const q = { ...p, main: { ...p.main!, closing: `<a https://x.kr/${encodeURIComponent('가나다라')}>보기</a>` } };
    expect(checkPost(q, { names: ['가나다라'] }).some((f) => f.code === 'C01' && f.where === '본문에 건 링크')).toBe(true);
  });
  it('굵게 표시가 이름을 숨기지 못한다', () => {
    const p = make('tech');
    expect(checkPost({ ...p, main: { ...p.main!, closing: '가나<b>다라</b> 이야기' } }, { names: ['가나다라'] }).some((f) => f.code === 'C01')).toBe(true);
    expect(checkPost({ ...p, links: { ...p.links, more: [{ label: '가나다라 사례', url: LINK }] } }, { names: ['가나다라'] }).some((f) => f.code === 'C01')).toBe(true);
  });
});

it('고객사 글이 아니면 사양·단계를 버린다', () => {
  const v = { ...mockFacts({ type: 'tech', sourceText: SRC.tech }), specs: [{ group: '', label: 'CPU', value: 'x', quote: null }], steps: [{ title: 'a', detail: 'b', quote: null }] };
  const f = readFacts('tech', v as never);
  expect(typeof f !== 'string' && [f.specs, f.steps]).toEqual([[], []]);
});

describe('채널 글', () => {
  it('기술자료 블로그 — 번호·표·링크 순서', () => {
    const { html, text } = renderBlog({ ...make('tech'), links: { product: LINK, estimate: LINK, more: [{ label: '지난 글', url: LINK }] } });
    expect(html).toContain('<strong>1. ');
    expect(html).toContain('<td><strong>구분</strong></td>');
    expect(html.indexOf('보러 가기')).toBeLessThan(html.indexOf('1. '));
    expect(text).toContain('지난 글 보러 가기');
    expect(html).not.toContain('도입</strong>');
  });
  it('기업소식은 「감사합니다.」로 끝낸다', () => {
    expect(renderBlog(make('monthly')).text.endsWith('감사합니다.')).toBe(true);
    expect(renderBlog(make('promo')).text).toContain('견적문의 하러 가기');
  });
  it('자료실 요약은 블로그 주소를 건다', () => {
    const p = make('tech');
    expect(renderDigest(p).blog).toBe('');
    expect(renderDigest({ ...p, published: { blog: { url: 'https://blog.naver.com/x/1', at: '' } } }).html).toContain('href="https://blog.naver.com/x/1"');
  });
  it('공지문의 게시판 이름', () => {
    const p = { ...make('promo', { brand: 'gstarcad' }), published: { cadkorea: { url: LINK, at: '' } } };
    expect(renderNotice(p, '').text).toContain('캐드코리아(공지사항)');
  });
  it('사진 폴더', () => expect(folderOf({ ...make('tech'), images: [] }, '2026-12-31').slug).toBe('20261231-nas'));
});

describe('미리보기에서 바로 고치기', () => {
  const strip = (h: string) => h.replace(/<span data-(?:e="[^"]*"|fact)>([\s\S]*?)<\/span>/g, '$1');
  it.each(ALL)('%s — 표시만 더할 뿐 글은 같고, 표시한 자리는 모두 읽힌다', (type) => {
    const p = make(type);
    for (const [a, b] of [[renderBlog(p, { mark: editMark }).html, renderBlog(p).html], [renderDigest(p, editMark).html, renderDigest(p).html], ...(type === 'case' || type === 'supply' ? [[renderItket(p, editMark).html, renderItket(p).html]] : [])]) {
      let s = a;
      for (let i = 0; i < 3; i++) s = strip(s);
      expect(s).toBe(b);
      for (const m of a.matchAll(/data-e="([^"]+)"/g)) expect(readAt(p, m[1]), m[1]).not.toBe('');
    }
  });
  it('고치면 그 자리만 바뀌고 굵게가 두 채널에 나온다', () => {
    const p = make('case');
    const path = 's|benefits|i|0|text';
    const n = writeAt(p, path, '새 <b>문장</b>');
    expect(readAt(n, path)).toBe('새 <b>문장</b>');
    expect(renderItket(n).html).toContain('새 <b>문장</b>');
    expect(renderBlog(n).html).toContain('새 <b>문장</b>');
    expect(renderBlog(n).text).toContain('새 문장');
    expect(n.main!.sections.filter((s, i) => s !== p.main!.sections[i])).toHaveLength(1);
  });
  it('빈 제목은 받지 않고, 문단을 비우면 빠진다', () => {
    const p = make('tech');
    expect(writeAt(p, 'titleBlog', ' ')).toBe(p);
    expect(writeAt(p, 's|intro|p|0', '').main!.sections[0].paragraphs).toHaveLength(0);
    expect(writeAt(p, 's|body-1|t|0|1', '바뀜').main!.sections[1].table!.rows[0][1]).toBe('바뀜');
    expect(writeAt(p, 'digest|0', '요약').social!.digest[0]).toBe('요약');
  });
  it('줄이 빠지면 뒤의 자리를 당긴다', () => {
    expect(shiftPath('s|a|p|2', 's|a|p|1')).toBe('s|a|p|1');
    expect(shiftPath('s|a|i|3|label', 's|a|i|1|text')).toBe('s|a|i|2|label');
    expect(shiftPath('s|a|p|0', 's|a|p|1')).toBe('s|a|p|0');
    expect(shiftPath('s|b|p|2', 's|a|p|1')).toBe('s|b|p|2');
    expect(shiftPath('s|a|i|1|label', 's|a|i|1|text')).toBe('');
    expect(shiftPath('digest|2', 'digest|0')).toBe('digest|1');
  });
  it('이름만 굵게 해도 조사가 맞는다', () => {
    expect(fillCustomer('<b>{{고객사}}</b>은(는) 좋다', '가나상')).toBe('<b>가나상</b>은 좋다');
    expect(fillCustomer('<b>{{고객사}}</b>는 좋다', '가나상')).toBe('<b>가나상</b>은 좋다');
    expect(fillCustomer('<b>{{고객사}}</b>(으)로', '가나다')).toBe('<b>가나다</b>로');
  });
  it('다른 태그는 글자로 남는다', () => expect(renderBlog(writeAt(make('tech'), 'closing', '<img src=x onerror=1><b>a</b>')).html).toContain('&lt;img src=x onerror=1&gt;<b>a</b>'));
});

it('목록은 종류 묶음으로 거른다', async () => {
  const old = globalThis.fetch;
  let url = '';
  globalThis.fetch = (async (u: string) => ((url = u), new Response('[]', { headers: { 'content-range': '*/0' } }))) as never;
  await restStore({ url: 'https://x.test', key: 'k' }).list({ types: ['tech', 'product'], page: 0, trash: false });
  globalThis.fetch = old;
  expect(url).toContain('type=in.(tech,product)');
});
