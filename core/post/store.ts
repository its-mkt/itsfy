// Postfy 글 저장 — 규칙(누가 무엇을 바꿀 수 있는지)과 DB(postfy_posts) 읽고 쓰기. Node·Deno 공용
// 표: supabase/migrations/20261231_postfy.sql (RLS 켬·정책 없음 → 함수가 service_role 로만)
import { type Post, type PostStatus, type PostSummary, STATUS_NAME, SOURCE_MAX, BRANDS, CHANNEL_NAME, isReadyType } from '../../shared/post.ts';
import { approvedStatus, checkPost, isApproved, settle } from '../../shared/postCheck.ts';

export const PAGE_SIZE = 20;
export const TRASH_DAYS = 30;
const DAY = 86_400_000;

export interface ListQuery { status?: PostStatus; types?: string[]; q?: string; page: number; trash: boolean }
export interface Row { post: Post; deletedAt: string | null }
export interface PostStore {
  list(q: ListQuery): Promise<{ items: PostSummary[]; total: number }>;
  get(id: string): Promise<Row | null>;
  /** 같은 id 가 있으면 false */
  insert(post: Post): Promise<boolean>;
  /** 읽었던 updatedAt 그대로일 때만 바꾼다. 그 사이 바뀌었으면 false */
  replace(row: Row, expected: string): Promise<boolean>;
  /** 이 시각 전에 휴지통에 넣은 글을 영구 삭제 */
  purge(before: string): Promise<void>;
}

/** 화면에 그대로 보낼 오류 */
export class PostError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const CONFLICT = '다른 사람이 먼저 고쳤습니다. 새로 불러온 뒤 다시 고치세요.';
const GONE = '글이 없습니다. 목록을 새로고침하세요.';

export const summaryOf = (p: Post, deletedAt: string | null): PostSummary => ({
  id: p.id, type: p.type, label: p.label, status: p.status, maskedCustomer: p.maskedCustomer, costUsd: p.costUsd, createdBy: p.createdBy, updatedBy: p.updatedBy, createdAt: p.createdAt, updatedAt: p.updatedAt, deletedAt,
});

// ───── 화면이 보낸 글 검사 ─────
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const orNull = (v: unknown, ok: (x: unknown) => boolean) => v === null || ok(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function checkInput(p: Post): string | null {
  if (!isObj(p) || !UUID.test(p.id ?? '') || !isReadyType(p.type) || !Object.hasOwn(STATUS_NAME, p.status ?? '')) return '글 값이 올바르지 않습니다.';
  if (!isStr(p.label) || !p.label.trim() || [...p.label].length > 120) return '글 이름을 1~120자로 적으세요.';
  if (!isStr(p.sourceText) || p.sourceText.length > SOURCE_MAX) return `원본 자료가 너무 깁니다. ${SOURCE_MAX.toLocaleString()}자 이내로 줄이세요.`;
  const arrs = [p.images, p.channels, p.overrides].every(Array.isArray);
  const objs = [p.facts, p.main, p.social, p.prevContent, p.nameCheck].every((v) => orNull(v, isObj)) && isObj(p.links) && isObj(p.published);
  const strs = [p.maskedCustomer, p.factsConfirmedAt, p.factsHash, p.mainHash].every((v) => orNull(v, isStr));
  if (!arrs || !objs || !strs || typeof p.revealCustomer !== 'boolean' || typeof p.noCustomer !== 'boolean' || !Number.isFinite(p.costUsd)) return '글 값이 올바르지 않습니다.';
  if ((p.brand !== undefined && !Object.hasOwn(BRANDS, p.brand)) || (p.consent !== undefined && typeof p.consent !== 'boolean') || !p.channels.every((c) => Object.hasOwn(CHANNEL_NAME, c)) || (p.links.more !== undefined && !(Array.isArray(p.links.more) && p.links.more.every((l) => isObj(l) && isStr(l.label) && isStr(l.url))))) return '글 값이 올바르지 않습니다.';
  if ((p.facts && !Array.isArray(p.facts.facts)) || (p.main && !Array.isArray(p.main.sections)) || (p.social && !Array.isArray(p.social.cards))) return '글 값이 올바르지 않습니다.';
  return null;
}

/** 서버가 정하는 값(만든 사람·승인·시각)은 화면이 보낸 것을 쓰지 않는다. 모르는 값은 버린다 */
function accept(p: Post, before: Post | null, by: string, at: string): Post {
  const old = new Map((before?.overrides ?? []).map((o) => [`${o.code}|${o.text}`, o]));
  const next: Post = {
    id: p.id, type: before?.type ?? p.type, label: p.label, status: p.status, maskedCustomer: p.maskedCustomer, noCustomer: p.noCustomer, brand: p.brand, consent: p.consent, sourceText: p.sourceText, facts: p.facts, factsConfirmedAt: p.factsConfirmedAt, factsHash: p.factsHash,
    main: p.main, social: p.social, mainHash: p.mainHash, prevContent: p.prevContent, images: p.images, channels: p.channels, revealCustomer: p.revealCustomer,
    nameCheck: p.nameCheck && { at: p.nameCheck.at, contentHash: p.nameCheck.contentHash, by: p.nameCheck.contentHash === before?.nameCheck?.contentHash ? before.nameCheck.by : by },
    overrides: p.overrides.map((o) => old.get(`${o.code}|${o.text}`) ?? { code: String(o.code), text: String(o.text), by, at }),
    approvedAt: before?.approvedAt ?? null, approvedBy: before?.approvedBy ?? null, costUsd: p.costUsd, links: p.links, published: p.published,
    createdAt: before?.createdAt ?? at, createdBy: before?.createdBy ?? by, updatedAt: at, updatedBy: by,
  };
  // 승인은 /approve 로만 — 저장으로는 이미 승인된 글을 그대로 둘 수만 있다. 「게시 완료」도 승인한 글만 (settle)
  if (isApproved(next.status) && !(before && isApproved(before.status) && before.approvedAt)) next.status = next.main ? 'generated' : 'draft';
  const out = before ? settle(before, next) : next;
  // DB(jsonb)는 NUL 과 반쪽 난 그림 글자를 받지 않는다
  return JSON.parse(JSON.stringify(out), (_k, v) => (typeof v === 'string' ? v.replace(/\0|\p{Surrogate}/gu, '') : v)) as Post;
}

/** 새 시각 — 읽었던 값과 반드시 달라야 다른 사람의 저장을 알아챈다 */
const stamp = (prev?: string) => new Date(Math.max(Date.now(), prev ? Date.parse(prev) + 1 : 0)).toISOString();

export async function listPosts(store: PostStore, q: ListQuery) {
  // 청소 실패로 목록이 막히지 않게
  await store.purge(new Date(Date.now() - TRASH_DAYS * DAY).toISOString()).catch((e) => console.error('[postfy] 휴지통 정리 실패', e));
  return store.list(q);
}
async function live(store: PostStore, id: string): Promise<Post> {
  const r = await store.get(id);
  if (!r) throw new PostError(404, GONE);
  if (r.deletedAt) throw new PostError(410, '휴지통에 있는 글입니다. 글 목록의 휴지통에서 복원한 뒤 여세요.');
  return r.post;
}
export const readPost = live;

export async function createPost(store: PostStore, input: Post, by: string): Promise<Post> {
  const bad = checkInput(input);
  if (bad) throw new PostError(400, bad);
  const p = accept({ ...input, nameCheck: null }, null, by, stamp());
  if (!(await store.insert(p))) throw new PostError(409, '이미 저장된 글입니다. 글 목록을 새로고침하세요.');
  return p;
}
export async function savePost(store: PostStore, id: string, input: Post, base: string, by: string): Promise<Post> {
  const bad = input?.id !== id ? '글 값이 올바르지 않습니다.' : checkInput(input);
  if (bad) throw new PostError(400, bad);
  const before = await live(store, id);
  if (before.updatedAt !== base) throw new PostError(409, CONFLICT);
  const next = accept(input, before, by, stamp(base));
  if (!(await store.replace({ post: next, deletedAt: null }, base))) throw new PostError(409, CONFLICT);
  return next;
}
/** 승인 — 저장된 글을 서버가 다시 점검한다. 실명(C01)은 서버가 이름을 모르므로 화면이 확인한 기록(nameCheck)의 지문으로 대신한다 */
export async function approvePost(store: PostStore, id: string, base: string, by: string): Promise<Post> {
  const before = await live(store, id);
  if (before.updatedAt !== base) throw new PostError(409, CONFLICT);
  if (!before.main) throw new PostError(400, '본문이 없습니다. 글을 먼저 만드세요.');
  if (!before.social) throw new PostError(400, 'SNS·카드 문구가 없습니다. 문구를 먼저 만드세요.');
  if (before.status === 'published' && before.approvedAt) throw new PostError(400, '이미 게시한 글입니다.');
  const errs = checkPost(before, { names: [] }).filter((f) => f.level === 'error');
  if (errs.length) throw new PostError(400, `점검 오류가 ${errs.length}개 남아 승인할 수 없습니다 (${errs[0].where}: ${errs[0].message})`);
  const at = stamp(base);
  const next: Post = { ...before, status: approvedStatus(before), approvedAt: at, approvedBy: by, updatedAt: at, updatedBy: by };
  if (!(await store.replace({ post: next, deletedAt: null }, base))) throw new PostError(409, CONFLICT);
  return next;
}
export async function trashPost(store: PostStore, id: string, by: string): Promise<void> {
  const p = await live(store, id);
  const at = stamp(p.updatedAt);
  if (!(await store.replace({ post: { ...p, updatedAt: at, updatedBy: by }, deletedAt: at }, p.updatedAt))) throw new PostError(409, CONFLICT);
}
export async function restorePost(store: PostStore, id: string, by: string): Promise<void> {
  const r = await store.get(id);
  if (!r) throw new PostError(404, GONE);
  if (!r.deletedAt) return;
  const at = stamp(r.post.updatedAt);
  if (!(await store.replace({ post: { ...r.post, updatedAt: at, updatedBy: by }, deletedAt: null }, r.post.updatedAt))) throw new PostError(409, CONFLICT);
}
// ───── DB (PostgREST) ─────
interface DbRow { id: string; type: string; label: string; status: string; published: Post['published']; data: Record<string, unknown>; created_by: string; updated_by: string; created_at: string; updated_at: string; deleted_at: string | null }
const iso = (s: string) => new Date(s).toISOString();

function toDb(r: Row): DbRow {
  const { id, type, label, status, published, createdBy, updatedBy, createdAt, updatedAt, ...data } = r.post;
  return { id, type, label, status, published, data, created_by: createdBy, updated_by: updatedBy, created_at: createdAt, updated_at: updatedAt, deleted_at: r.deletedAt };
}
const fromDb = (d: DbRow): Row => ({
  post: { ...(d.data as unknown as Post), id: d.id, type: d.type as Post['type'], label: d.label, status: d.status as PostStatus, published: d.published, createdBy: d.created_by, updatedBy: d.updated_by, createdAt: iso(d.created_at), updatedAt: iso(d.updated_at) },
  deletedAt: d.deleted_at && iso(d.deleted_at),
});

export function restStore(cfg: { url: string; key: string }): PostStore {
  const call = async (query: string, init: { method?: string; prefer?: string; body?: unknown; ok?: number[] } = {}) => {
    const r = await fetch(`${cfg.url}/rest/v1/postfy_posts${query}`, {
      method: init.method ?? 'GET',
      headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json', ...(init.prefer ? { Prefer: init.prefer } : {}) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(8_000),
    });
    if (!r.ok && !init.ok?.includes(r.status)) {
      console.error('[postfy] DB', r.status, (await r.text()).slice(0, 300));
      throw new PostError(502, '글 저장소가 응답하지 않습니다. 잠시 뒤 다시 시도하세요.');
    }
    return r;
  };
  const e = encodeURIComponent;
  return {
    async list(q) {
      // 검색어의 * % _ \ 는 와일드카드라 뺀다
      const word = (q.q ?? '').replace(/[*%_\\]/g, ' ').trim();
      const where = [q.trash ? 'deleted_at=not.is.null' : 'deleted_at=is.null', q.status && `status=eq.${e(q.status)}`, q.types?.length && `type=in.(${q.types.map(e).join(',')})`, word && `label=ilike.${e(`*${word}*`)}`].filter(Boolean).join('&');
      const r = await call(`?select=id,type,label,status,created_by,updated_by,created_at,updated_at,deleted_at,masked:data->>maskedCustomer,cost:data->costUsd&${where}&order=updated_at.desc,id.desc&limit=${PAGE_SIZE}&offset=${q.page * PAGE_SIZE}`, { prefer: 'count=exact', ok: [416] });
      const total = Number(r.headers.get('content-range')?.split('/')[1]) || 0;
      const rows = r.status === 416 ? [] : ((await r.json()) as (DbRow & { masked: string | null; cost: number | null })[]);
      return { total, items: rows.map((d) => ({ id: d.id, type: d.type as Post['type'], label: d.label, status: d.status as PostStatus, maskedCustomer: d.masked, costUsd: Number(d.cost ?? 0), createdBy: d.created_by, updatedBy: d.updated_by, createdAt: iso(d.created_at), updatedAt: iso(d.updated_at), deletedAt: d.deleted_at && iso(d.deleted_at) })) };
    },
    async get(id) {
      const rows = (await (await call(`?id=eq.${e(id)}&select=*`)).json()) as DbRow[];
      return rows[0] ? fromDb(rows[0]) : null;
    },
    async insert(post) {
      return (await call('', { method: 'POST', prefer: 'return=minimal', body: toDb({ post, deletedAt: null }), ok: [409] })).status !== 409;
    },
    async replace(row, expected) {
      const { id, ...body } = toDb(row);
      const rows = (await (await call(`?id=eq.${e(id)}&updated_at=eq.${e(expected)}&select=id`, { method: 'PATCH', prefer: 'return=representation', body })).json()) as unknown[];
      return rows.length > 0;
    },
    async purge(before) {
      await call(`?deleted_at=lt.${e(before)}`, { method: 'DELETE', prefer: 'return=minimal' });
    },
  };
}
