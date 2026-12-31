import { describe, expect, it } from 'vitest';
import { PAGES, pageIn, pageUrl } from '../shared/pages';

describe('화면 주소', () => {
  it('주소를 만들고 다시 읽으면 같은 메뉴', () => {
    for (const base of ['/', '/itsfy/', '/pagefy/'])
      for (const tool of ['pagefy', 'postfy', 'notefy'] as const) {
        expect(pageIn(base, tool, pageUrl(base, tool))).toBe('');
        for (const p of PAGES[tool]) expect(pageIn(base, tool, pageUrl(base, tool, p as never))).toBe(p);
      }
    expect(pageUrl('/itsfy/', 'pagefy', 'jobs')).toBe('/itsfy/pagefy/jobs/');
  });
  it('끝 빗금이 없거나 index.html 이어도 읽고, 모르는 메뉴는 첫 화면', () => {
    expect(pageIn('/', 'pagefy', '/pagefy/jobs')).toBe('jobs');
    expect(pageIn('/', 'pagefy', '/pagefy/jobs/index.html')).toBe('jobs');
    expect(pageIn('/', 'pagefy', '/pagefy/zzz/')).toBe('');
    expect(pageIn('/', 'postfy', '/pagefy/help/')).toBe('');
  });
});
