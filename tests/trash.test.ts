// 휴지통 30일 자동 삭제 — 되돌릴 수 없으므로 「지우지 않아야 할 때」를 중심으로 본다
import { describe, expect, it, vi } from 'vitest';
import type { Job } from '../src/lib/jobs';
import { purgeExpired, type TrashDeps } from '../src/lib/trash';
import { daysLeft, trashCutoff, TRASH_FROM } from '../src/lib/trashDays';

const DAY = 86_400_000;
const base = 'https://x/data/detail/itket/p';
const html = `<img src="${base}/s01_bg1.jpg"><img src="${base}/s02_bg1.jpg">`;
const meta = { productName: '제품', channel: 'itket', slug: 'p', rev: '20261125', publicRoot: 'https://x/data/detail', date: '2026-11-25' };
const job = (o: Partial<Job> = {}) => ({ id: 'a', fileName: 'a.psd', settings: { productName: '제품' }, meta, html, uploadedAt: 1, deletedAt: 1, ...o }) as unknown as Job;
const ok = { removed: [], missing: [], failed: [], left: [], backups: 0, folderRemoved: false };

const run = async (j: Job, o: Partial<TrashDeps> = {}, canImages = true) => {
  vi.useFakeTimers({ now: TRASH_FROM + 31 * DAY });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const del = vi.fn(o.del ?? (async () => ok));
  const purge = vi.fn(async () => {});
  const n = await purgeExpired(canImages, { expired: async () => [j], full: async (x) => x, others: async () => ({ jobs: [], scope: 'account' }), stillExpired: async () => true, purge, ...o, del } as TrashDeps);
  vi.useRealTimers();
  return { n, del, purge };
};

describe('남은 날', () => {
  it('예전에 지운 작업은 안내를 시작한 날부터 30일', () => {
    expect(daysLeft(TRASH_FROM - 100 * DAY, TRASH_FROM)).toBe(30);
    expect(daysLeft(TRASH_FROM + DAY, TRASH_FROM + 25 * DAY)).toBe(6);
    expect(daysLeft(TRASH_FROM, TRASH_FROM + 30 * DAY)).toBe(0);
    expect(daysLeft(undefined)).toBe(30);
  });
  it('안내 기간이 다 지나기 전에는 지울 대상이 없다', () => {
    expect(trashCutoff(0, TRASH_FROM + 30 * DAY - 1)).toBeNull();
    expect(trashCutoff(0, TRASH_FROM + 30 * DAY)).toBe(TRASH_FROM);
    expect(trashCutoff(7, TRASH_FROM + 23 * DAY)).toBe(TRASH_FROM);
  });
});

describe('purgeExpired', () => {
  it('올린 이미지를 지운 뒤 기록을 지운다', async () => {
    const r = await run(job());
    expect(r.del.mock.calls[0][1]).toEqual(['s01_bg1.jpg', 's02_bg1.jpg']);
    expect(r.purge).toHaveBeenCalledWith('a');
    expect(r.n).toBe(1);
  });
  it('다른 작업이 쓰는 이미지는 남긴다', async () => {
    const r = await run(job(), { others: async () => ({ jobs: [job({ id: 'b', html: `<img src="${base}/s01_bg1.jpg">` })], scope: 'account' }) });
    expect(r.del.mock.calls[0][1]).toEqual(['s02_bg1.jpg']);
    expect(r.n).toBe(1);
  });
  it('올린 적 없는 작업은 서버를 건드리지 않고 기록만', async () => {
    const r = await run(job({ uploadedAt: undefined }), {}, false);
    expect(r.del).not.toHaveBeenCalled();
    expect(r.n).toBe(1);
  });
  it('남은 파일이 있으면 이어서 지운다', async () => {
    let i = 0;
    const r = await run(job(), { del: async () => (i++ ? ok : { ...ok, left: ['s02_bg1.jpg'] }) });
    expect(r.del).toHaveBeenCalledTimes(2);
    expect(r.n).toBe(1);
  });
  it.each<[string, Partial<Job>, Partial<TrashDeps>, boolean]>([
    ['이미지 서버 연결 없음', {}, {}, false],
    ['아직 30일 전', { deletedAt: TRASH_FROM + 5 * DAY }, {}, true],
    ['그 사이 복원', {}, { stillExpired: async () => false }, true],
    ['계정 작업을 다 못 봄', {}, { others: async () => ({ jobs: [], scope: 'browser' }) }, true],
    ['같은 폴더 확인 실패', {}, { others: async () => { throw new Error('x'); } }, true],
    ['예전 주소 규칙', { baseUrl: 'https://old/20261101' }, {}, true],
  ])('%s — 아무것도 지우지 않는다', async (_n, j, d, img) => {
    const r = await run(job(j), d, img);
    expect(r.del).not.toHaveBeenCalled();
    expect(r.purge).not.toHaveBeenCalled();
    expect(r.n).toBe(0);
  });
  it('이미지를 못 지우면 기록을 남긴다', async () => {
    const r = await run(job(), { del: async () => ({ ...ok, failed: [{ file: 's01_bg1.jpg', error: '550' }] }) });
    expect(r.purge).not.toHaveBeenCalled();
  });
});
