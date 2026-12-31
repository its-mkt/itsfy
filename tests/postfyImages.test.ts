import { describe, expect, it } from 'vitest';
import { parsePaths, toImageUrl, withRole } from '../src/postfy/lib/imagePath';
import { newPost, withFacts, withMain } from '../src/postfy/lib/post';
import { renderItket } from '../src/postfy/lib/render/itket';
import { mockFacts } from '../server/postMock';

const B = 'https://itketweb.hgodo.com/data/post/itket/case-study/2026/20261217-hp-z4-g5';
const P = '/data/post/itket/case-study/2026/20261217-hp-z4-g5';

describe('알드라이브 경로 → 웹 주소', () => {
  it('여러 꼴의 경로를 같은 주소로', () => {
    for (const s of [`${P}/01.jpg`, `${P.slice(1)}/01.jpg`, `ftp://itketweb.hgodo.com${P}/01.jpg`, `ftp://itketweb.hgodo.com:21${P}/01.jpg`, `itketweb.hgodo.com${P}/01.jpg`, `http://itketweb.hgodo.com${P}/01.jpg`, `${B}/01.jpg`, `"${P}/01.jpg"`, P.replace(/\//g, '\\') + '\\01.jpg'])
      expect(toImageUrl(s), s).toEqual({ url: `${B}/01.jpg` });
  });
  it('접속 정보는 버린다', () => {
    const r = toImageUrl(`ftp://user:p@ss@itketweb.hgodo.com${P}/01.jpg`);
    expect(r).toEqual({ url: `${B}/01.jpg` });
    expect(toImageUrl('https://user:pw@a.com/1.jpg').error).toBeTruthy();
  });
  it('한글·공백은 주소로 바꾸고 두 번 바꾸지 않는다', () => {
    const u = 'https://itketweb.hgodo.com/data/post/%ED%98%84%EC%9E%A5%20(1).jpg';
    expect(toImageUrl('/data/post/현장 (1).jpg').url).toBe(u);
    expect(toImageUrl(u).url).toBe(u);
  });
  it('다른 사이트 https 주소는 그대로', () => expect(toImageUrl('https://a.com/x?id=1').url).toBe('https://a.com/x?id=1'));
  it('못 바꾸는 것은 이유를 알린다', () => {
    expect(toImageUrl('C:\\사진\\1.jpg').error).toContain('이 PC');
    expect(toImageUrl(`${P}/`).error).toContain('폴더가 아니라');
    expect(toImageUrl('ftp://ftp.other.com/a/1.jpg').error).toContain('ftp.other.com');
    expect(toImageUrl('01.jpg').error).toContain('/data/');
    expect(toImageUrl('javascript:alert(1)').error).toBeTruthy();
    expect(toImageUrl('http://a.com/1.jpg').error).toContain('https://');
  });
  it('여러 장 — 줄바꿈·「 / 」·공백·쉼표, 겹친 것은 한 번', () => {
    const want = [`${B}/1.jpg`, `${B}/2.jpg`];
    for (const sep of ['\n', ' / ', ' ', ', ', '\r\n\r\n']) expect(parsePaths(`${P}/1.jpg${sep}${P}/2.jpg`), JSON.stringify(sep)).toEqual({ urls: want, errors: [] });
    expect(parsePaths(`${P}/1.jpg\n${P}/1.jpg\n01.jpg`)).toMatchObject({ urls: [want[0]], errors: [{ text: '01.jpg' }] });
  });
});

describe('글에 넣기', () => {
  it('쓰임별로 바꾸고 고친 설명은 남긴다', () => {
    let l = withRole([], 'photo', ['a', 'b'], 'HP');
    expect(l.map((x) => x.alt)).toEqual(['HP 현장 사진 1', 'HP 현장 사진 2']);
    l = withRole([{ ...l[0], alt: '고침' }, l[1]], 'thumb', ['t'], 'HP');
    l = withRole(l, 'photo', ['b', 'a', 'c'], 'HP');
    expect(l.map((x) => [x.role, x.url, x.alt])).toEqual([['thumb', 't', 'HP 썸네일'], ['photo', 'b', 'HP 현장 사진 1'], ['photo', 'a', '고침'], ['photo', 'c', 'HP 현장 사진 3']]);
  });
  it('새 글에서 넣은 사진·링크가 사실을 뽑아도 남는다', () => {
    const sourceText = '설치일: 2026-12-17\n도입 장비: HP Z4 G5 워크스테이션\n수량: 3대';
    const mk = (product: string) => withFacts(newPost({ type: 'case', sourceText, maskedCustomer: null, noCustomer: true, revealCustomer: false, images: withRole([], 'thumb', ['https://a.com/1.jpg'], null), links: { product, estimate: 'https://e.com/' } }), mockFacts({ type: 'case', sourceText }));
    const p = mk('https://www.itket.com/goods/1');
    expect(p.links).toEqual({ product: 'https://www.itket.com/goods/1', estimate: 'https://e.com/' });
    expect(p.images[0].alt).toMatch(/HP Z4 G5.* 썸네일$/);
    expect(mk('').links.product).toContain('goods_search');
  });
  it('사양이 없는 자료여도 제품 이미지가 글에 한 번 나온다', () => {
    const sourceText = '설치일: 2026-12-17\n도입 장비: HP Z4 G5 워크스테이션\n수량: 3대';
    const p = withFacts(newPost({ type: 'case', sourceText, maskedCustomer: null, noCustomer: true, revealCustomer: false, images: withRole([], 'product', ['https://a.com/p.jpg'], null) }), mockFacts({ type: 'case', sourceText }));
    const main = { titleItket: '제목', titleBlog: '제목', summary: '', greeting: '', closing: '', sections: [], hashtags: [] };
    for (const specs of [[], p.facts!.specs]) expect(renderItket(withMain({ ...p, facts: { ...p.facts!, specs } }, main)).html.split('https://a.com/p.jpg')).toHaveLength(2);
    expect(renderItket(withMain({ ...p, images: [], facts: { ...p.facts!, specs: [] } }, main)).html).not.toContain('id="specs"');
  });
});
