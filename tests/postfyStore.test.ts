import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Post } from '../shared/post';
import { contentHash } from '../shared/postCheck';
import { hashOf, hashText } from '../shared/post';
import { type PostApiDeps, handlePost } from '../core/post/api';
import { PAGE_SIZE, restStore } from '../core/post/store';
import { fileStore } from '../server/postStore';
import { mockFacts, mockMain, mockRevise, mockSocial } from '../server/postMock';
import { newPost, withFacts, withMain, withSocial } from '../src/postfy/lib/post';
import { upgrade } from '../src/postfy/lib/legacy';
import { Saver, type SaveState } from '../src/postfy/lib/saver';
import { folderOf, folderUrl, namesFor, targetOf } from '../src/postfy/lib/photos';
import { UPLOAD_FILE_RE, checkTarget } from '../core/upload';

const SRC = '설치일: 2026-12-17\n도입 장비: HP Z4 G5 워크스테이션\n수량: 3대\n구축 목적: 설계 업무\n메모리: 128GB DDR5-4800\n1. 장비 확인';
const blank = () => newPost({ type: 'case', sourceText: SRC, maskedCustomer: '**엠', noCustomer: false, revealCustomer: false });
/** 점검 오류가 없는 글 (이름 확인 기록 포함) */
function ready(p: Post): Post {
  const facts = mockFacts({ type: 'case', sourceText: SRC });
  let x = withMain(withFacts(p, facts), mockMain({ part: 'main', type: 'case', facts }));
  x = withSocial(x, mockSocial({ part: 'social', type: 'case', facts, main: x.main! }));
  return { ...x, nameCheck: { at: '2026-12-31T00:00:00Z', contentHash: contentHash(x) } };
}

let file: string;
let who = { role: 'member', email: 'a@x.test' };
const deps = (): PostApiDeps => ({
  identify: async () => who, store: fileStore(file), ops: null, rules: async () => ({ common: '', type: '' }), rulesAt: async () => null,
  client: () => { throw new Error('부르면 안 됨'); }, hasKey: () => false, model: 'm', timeLimitMs: 0,
  mock: { facts: mockFacts, main: mockMain, social: mockSocial, revise: mockRevise },
});
async function call(method: string, p: string, body?: unknown, d = deps()) {
  const r = await handlePost(new Request(`https://x.test/functions/v1/postfy/${p}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }), d);
  const text = await r.text();
  return { status: r.status, text, json: (r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null) as never as { error: string; items: Post[]; total: number } & Post };
}
beforeEach(() => {
  file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'postfy-test-')), 'p.json');
  who = { role: 'member', email: 'a@x.test' };
});
afterEach(() => {
  fs.rmSync(path.dirname(file), { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe('권한', () => {
  it('승인되지 않은 계정은 어떤 주소도 못 쓴다 (목록 포함)', async () => {
    const id = blank().id;
    for (const [role, st] of [['guest', 401], ['invalid', 401], ['pending', 403], ['none', 403], ['revoked', 403], ['unknown', 403]] as const) {
      who = { role, email: 'z@x.test' };
      for (const [m, p] of [['GET', 'posts'], ['GET', 'health'], ['GET', `posts/${id}`], ['POST', 'posts'], ['PUT', `posts/${id}`], ['DELETE', `posts/${id}`], ['POST', 'facts']]) expect((await call(m, p, m === 'GET' ? undefined : {})).status, `${role} ${m} ${p}`).toBe(st);
    }
  });
  it('저장소가 없으면 503, 없는 주소는 404', async () => {
    expect((await call('GET', 'posts', undefined, { ...deps(), store: null })).status).toBe(503);
    expect((await call('GET', 'nope')).status).toBe(404);
    expect((await call('GET', 'posts/abc')).status).toBe(404);
  });
});

describe('저장', () => {
  it('만든 사람·시각은 서버가 정한다', async () => {
    const p = { ...blank(), createdBy: 'fake', approvedBy: 'fake', approvedAt: 'x', status: 'approved' as const };
    const r = await call('POST', 'posts', { post: p });
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ createdBy: 'a@x.test', updatedBy: 'a@x.test', approvedBy: null, approvedAt: null, status: 'draft' });
    expect((await call('POST', 'posts', { post: p })).status).toBe(409);
  });
  it('두 사람이 같은 글을 고치면 나중 사람은 409, 먼저 고친 글이 남는다', async () => {
    const p = (await call('POST', 'posts', { post: blank() })).json;
    who.email = 'b@x.test';
    const first = await call('PUT', `posts/${p.id}`, { post: { ...p, label: '먼저' }, updatedAt: p.updatedAt });
    expect(first.status).toBe(200);
    expect(first.json.updatedAt > p.updatedAt).toBe(true);
    who.email = 'a@x.test';
    const second = await call('PUT', `posts/${p.id}`, { post: { ...p, label: '나중' }, updatedAt: p.updatedAt });
    expect(second.status).toBe(409);
    expect(second.json.error).toContain('다른 사람이 먼저 고쳤습니다');
    expect((await call('GET', `posts/${p.id}`)).json).toMatchObject({ label: '먼저', updatedBy: 'b@x.test', createdBy: 'a@x.test' });
  });
  it('잘못된 값은 저장하지 않는다', async () => {
    const p = blank();
    for (const bad of [{ label: '' }, { label: 'x'.repeat(121) }, { type: 'zzz' }, { brand: 'x' }, { channels: ['x'] }, { links: { product: '', estimate: '', more: [1] } }, { status: 'toString' }, { images: null }, { main: { a: 1 } }, { sourceText: 'x'.repeat(40_001) }, { id: '1' }]) expect((await call('POST', 'posts', { post: { ...p, ...bad } })).status, JSON.stringify(bad).slice(0, 40)).toBe(400);
    expect((await call('POST', 'posts', {})).status).toBe(400);
  });
  it('DB 가 못 받는 글자를 뺀다', async () => {
    const r = await call('POST', 'posts', { post: { ...blank(), sourceText: 'a\0b\ud83dc😀\\u0000' } });
    expect(r.json.sourceText).toBe('abc😀\\u0000');
  });
});

describe('승인', () => {
  const saved = async (f: (p: Post) => Post = (x) => x) => {
    const p = (await call('POST', 'posts', { post: blank() })).json;
    return (await call('PUT', `posts/${p.id}`, { post: f(ready(p)), updatedAt: p.updatedAt })).json;
  };
  const fix = (p: Post): Post => ({ ...p, images: [], links: { product: 'https://a.test/', estimate: 'https://a.test/' } });
  const okPost = (p: Post) => { const x = fix(p); return { ...x, nameCheck: { at: 'x', contentHash: contentHash(x) } }; };
  it('점검을 통과하면 승인자를 남기고, 저장으로는 승인할 수 없다', async () => {
    const p = await saved(okPost);
    for (const status of ['published', 'approved'] as const) {
      const cur = (await call('GET', `posts/${p.id}`)).json;
      expect((await call('PUT', `posts/${p.id}`, { post: { ...p, status }, updatedAt: cur.updatedAt })).json.status).toBe('generated');
    }
    const now = (await call('GET', `posts/${p.id}`)).json;
    who.email = 'b@x.test';
    const r = await call('POST', `posts/${p.id}/approve`, { updatedAt: now.updatedAt });
    expect(r.json.error).toBeUndefined();
    expect(r.json).toMatchObject({ status: 'approved', approvedBy: 'b@x.test' });
    // 글을 고치면 풀린다
    const e = await call('PUT', `posts/${p.id}`, { post: { ...r.json, main: { ...r.json.main!, closing: '고침' } }, updatedAt: r.json.updatedAt });
    expect(e.json).toMatchObject({ status: 'generated', approvedBy: null, approvedAt: null });
  });
  it('이름 확인 기록이 없거나 다른 글의 것이면 거절, 옛 시각이면 409', async () => {
    const p = await saved((x) => ({ ...fix(x), nameCheck: { at: 'x', contentHash: 'zzz' } }));
    expect((await call('POST', `posts/${p.id}/approve`, { updatedAt: p.updatedAt })).json.error).toContain('승인할 수 없습니다');
    const q = await saved(okPost);
    expect((await call('POST', `posts/${q.id}/approve`, { updatedAt: '2020-01-01T00:00:00.000Z' })).status).toBe(409);
  });
});

describe('목록·휴지통', () => {
  it('20개씩, 검색·상태로 거르고 본문은 싣지 않는다', async () => {
    for (let i = 0; i < PAGE_SIZE + 2; i++) await call('POST', 'posts', { post: { ...blank(), label: `글 ${i}` } });
    const a = (await call('GET', 'posts?page=0')).json;
    expect([a.items.length, a.total]).toEqual([PAGE_SIZE, PAGE_SIZE + 2]);
    expect(a.items[0]).not.toHaveProperty('sourceText');
    expect((await call('GET', 'posts?page=1')).json.items).toHaveLength(2);
    expect((await call('GET', `posts?q=${encodeURIComponent('글 21')}`)).json.total).toBe(1);
    expect((await call('GET', 'posts?status=approved')).json.total).toBe(0);
  });
  it('휴지통 → 복원, 30일 지나면 영구 삭제', async () => {
    const p = (await call('POST', 'posts', { post: blank() })).json;
    expect((await call('DELETE', `posts/${p.id}`)).status).toBe(200);
    expect((await call('GET', 'posts')).json.total).toBe(0);
    expect((await call('GET', `posts/${p.id}`)).status).toBe(410);
    expect((await call('PUT', `posts/${p.id}`, { post: p, updatedAt: p.updatedAt })).status).toBe(410);
    expect((await call('GET', 'posts?trash=1')).json.total).toBe(1);
    await call('POST', `posts/${p.id}/restore`, {});
    expect((await call('GET', 'posts')).json.total).toBe(1);
    await call('DELETE', `posts/${p.id}`);
    const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
    rows[0].deletedAt = new Date(Date.now() - 31 * 86_400_000).toISOString();
    fs.writeFileSync(file, JSON.stringify(rows));
    expect((await call('GET', 'posts?trash=1')).json.total).toBe(0);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual([]);
  });
});

describe('생성', () => {
  it('MOCK 은 스트림으로 JSON 하나를 준다. 키가 없으면 500, 한도면 429', async () => {
    const r = await call('POST', 'facts', { type: 'case', sourceText: SRC });
    expect(r.text).toContain('"type":"done"');
    expect((await call('POST', 'facts', { type: 'case', sourceText: SRC }, { ...deps(), mock: undefined })).status).toBe(500);
    expect((await call('POST', 'facts', { type: 'zzz', sourceText: SRC })).status).toBe(400);
    // 이번 달 사용액이 상한을 넘으면 만들기만 막고 저장·목록은 된다
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (u) => Response.json(String(u).includes('pagefy_settings') ? [{ key: 'monthly_cap_usd', value: 1 }] : String(u).includes('rpc') ? 999 : [{ cost_usd: 999 }]));
    const capped = { ...deps(), mock: undefined, hasKey: () => true, ops: { url: 'https://db.test', key: 'k' } as never };
    expect((await call('POST', 'facts', { type: 'case', sourceText: SRC }, capped)).status).toBe(429);
    expect((await call('GET', 'posts', undefined, capped)).status).toBe(200);
  });
});

describe('DB 저장소 (PostgREST 요청)', () => {
  const p = ready(blank());
  it('저장은 읽었던 시각이 같을 때만, 응답이 비면 실패', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json([]));
    expect(await restStore({ url: 'https://db.test', key: 'k' }).replace({ post: p, deletedAt: null }, '2026-12-31T00:00:00.000Z')).toBe(false);
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toContain(`id=eq.${p.id}&updated_at=eq.2026-12-31T00%3A00%3A00.000Z`);
    expect(init.method).toBe('PATCH');
    const b = JSON.parse(String(init.body));
    expect(b).not.toHaveProperty('id');
    expect(b.data).not.toHaveProperty('updatedAt');
    expect(b.data.sourceText).toBe(SRC);
  });
  it('검색어의 와일드카드를 빼고, 넣었다 꺼낸 글이 같다', async () => {
    let row: unknown;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (u, i) => {
      if (i?.method === 'POST') return (row = JSON.parse(String(i.body))), new Response(null, { status: 201 });
      return Response.json(String(u).includes('select=*') ? [row] : [], { headers: { 'content-range': '*/0' } });
    });
    const s = restStore({ url: 'https://db.test', key: 'k' });
    await s.insert(p);
    expect((await s.get(p.id))!.post).toEqual(p);
    await s.list({ page: 1, trash: false, q: '*a%' });
    expect(String(vi.mocked(fetch).mock.calls.at(-1)![0])).toContain('label=ilike.*a*'.replace(/\*/g, encodeURIComponent('*')));
  });
});

describe('지문', () => {
  it('키 순서가 달라도 같다', () => expect(hashOf({ a: 1, b: { c: 1, d: [2] } })).toBe(hashOf({ b: { d: [2], c: 1 }, a: 1 })));
  it('1단계 글의 옛 지문을 새 지문으로', () => {
    const p = ready(blank());
    const old = { ...p, mainHash: hashText(JSON.stringify(p.main)) };
    expect(upgrade(old).mainHash).toBe(hashOf(p.main));
    expect(upgrade({ ...p, mainHash: 'stale' }).mainHash).toBe('stale');
  });
});

describe('저장 모으기', () => {
  const p = blank();
  it('잇따른 고침은 한 번에, 저장 중에 고친 것은 이어서', async () => {
    const seen: string[] = [];
    let n = 0;
    const s = new Saver(p.id, 't0', async (x, base) => (seen.push(`${base}:${x.label}`), await Promise.resolve(), { ...x, updatedAt: `t${++n}` }), () => {}, 5);
    s.change({ ...p, label: 'a' });
    s.change({ ...p, label: 'b' });
    const f = s.flush();
    s.change({ ...p, label: 'c' });
    expect(await f).toBe(true);
    expect(seen).toEqual(['t0:b', 't1:c']);
    expect([s.dirty, s.updatedAt]).toEqual([false, 't2']);
  });
  it('409 면 멈추고, 다른 오류는 다시 저장할 수 있다', async () => {
    const st: SaveState[] = [];
    let err: Error | null = Object.assign(new Error('끊김'), { status: 502 });
    const put = vi.fn(async (x: Post) => { if (err) throw err; return x; });
    const s = new Saver(p.id, 't0', put, (x) => st.push(x), 5);
    s.change(p);
    expect(await s.flush()).toBe(false);
    expect([st.at(-1)!.state, s.dirty]).toEqual(['error', true]);
    err = null;
    expect(await s.flush()).toBe(true);
    err = Object.assign(new Error('먼저'), { status: 409 });
    s.change(p);
    await s.flush();
    expect(st.at(-1)!.state).toBe('conflict');
    const calls = put.mock.calls.length;
    s.change(p);
    expect(await s.flush()).toBe(false);
    expect(put.mock.calls.length).toBe(calls);
  });
});

describe('사진 올리기', () => {
  const p = ready(blank());
  it('폴더는 날짜·제품, 이미 올린 폴더가 있으면 그대로', () => {
    expect(folderOf({ ...p, images: [] })).toEqual({ year: '2026', slug: '20261217-hp-z4-g5' });
    expect(folderOf({ facts: null, images: [] }, '2026-12-31')).toEqual({ year: '2026', slug: '20261231-case' });
    const url = `${folderUrl({ ...p, images: [] })}s01_img1-photo.jpg`;
    expect(url).toBe('https://itketweb.hgodo.com/data/post/itket/case-study/2026/20261217-hp-z4-g5/s01_img1-photo.jpg');
    expect(folderOf({ facts: null, images: [{ url, role: 'photo', alt: '' }] })).toEqual({ year: '2026', slug: '20261217-hp-z4-g5' });
  });
  it('서버 업로드 규칙에 맞고 있는 파일과 겹치지 않는다', () => {
    const n = namesFor(['thumb', 'photo', 'photo', 'product'], ['s01_img1-photo.jpg']);
    expect(n).toEqual(['s00_img1-thumb.jpg', 's01_img2-photo.jpg', 's01_img3-photo.jpg', 's02_img1-product.jpg']);
    n.forEach((x) => expect(x).toMatch(UPLOAD_FILE_RE));
    expect(checkTarget({ host: '', port: 21, user: '', pass: '', root: '/data/detail', publicBase: 'https://itketweb.hgodo.com/data/detail' }, targetOf(p))).toBeNull();
  });
});
