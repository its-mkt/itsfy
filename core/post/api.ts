// Postfy 서버 한 벌 — Supabase 함수(postfy)와 로컬 서버(/api/post)가 같은 처리를 쓴다 (docs/postfy-plan.md 8절)
import type Anthropic from '@anthropic-ai/sdk';
import type { StreamEvent } from '../../shared/types.ts';
import { type FactsRequest, type MainContent, type Post, type PostFacts, type PostHealth, type PostStatus, type ReadyType, type ReviseRequest, type Section, type SocialContent, type WriteMainRequest, type WriteRequest, type WriteSocialRequest, POST_TYPES, STATUS_NAME, isReadyType, subjectOf } from '../../shared/post.ts';
import { corsHeaders, deny, json, sse } from '../edge.ts';
import { type OpsConfig, type RunInfo, budgetBlock, getBudget, trackRun } from '../ops.ts';
import { type RunConfig, describeError, usageOfError } from '../run.ts';
import { type PostRules, factsMessages, reviseMessages, writeMessages } from './prompt.ts';
import { factsSchema, mainSchema, sectionSchema, socialSchema } from './schema.ts';
import { readFacts, readMain, readSection, readSocial, validateFactsRequest, validateReviseRequest, validateWriteRequest } from './validate.ts';
import { runJson } from '../runJson.ts';
import { type PostStore, PostError, UUID, approvePost, createPost, listPosts, readPost, restorePost, savePost, trashPost } from './store.ts';

export interface PostApiDeps {
  identify: (req: Request) => Promise<{ role: string; email: string }>;
  store: PostStore | null;
  ops: OpsConfig | null;
  rules: (type: ReadyType) => Promise<PostRules>;
  /** 규칙을 마지막으로 고친 때. copies = 원본 대신 저장소 사본을 쓰는 파일 (로컬만) */
  rulesAt: () => Promise<{ at: string | null; copies: string[] }>;
  client: () => Anthropic;
  hasKey: () => boolean;
  model: string;
  /** 요청 하나의 시간 제한 (0 = 없음) */
  timeLimitMs: number;
  /** MOCK=1 — Claude 대신 예시 */
  mock?: { facts: (b: FactsRequest) => PostFacts; main: (b: WriteMainRequest) => MainContent; social: (b: WriteSocialRequest) => SocialContent; revise: (b: ReviseRequest) => Section };
}

const wants = (b: unknown) => (b as WriteSocialRequest).sns !== false;
const GEN_MAX = 300_000;
const POST_MAX = 900_000;

async function bodyOf<T>(req: Request, max: number): Promise<T> {
  const t = await req.text();
  if (t.length > max) throw new PostError(400, '글이 너무 깁니다. 원본 자료나 본문을 줄이세요.');
  try {
    return JSON.parse(t) as T;
  } catch {
    throw new PostError(400, '요청 본문을 읽지 못했습니다.');
  }
}

export async function handlePost(req: Request, d: PostApiDeps): Promise<Response> {
  const t0 = Date.now();
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req) });
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^.*\/(?:postfy|post)(?=\/|$)/, '').split('/').filter(Boolean);
  try {
    const { role, email } = await d.identify(req);
    const no = deny(req, role);
    if (no) return no;
    if (parts[0] === 'health' && req.method === 'GET') {
      const [budget, rules] = await Promise.all([d.ops ? getBudget(d.ops).catch(() => undefined) : undefined, d.rulesAt().catch(() => ({ at: null, copies: [] }))]);
      const h: PostHealth = { ok: true, mock: !!d.mock, hasKey: d.hasKey(), model: d.model, rulesAt: rules.at, ruleCopies: rules.copies, budget };
      return json(req, 200, h);
    }
    if (parts[0] === 'posts') return await posts(req, url, parts, d, email);
    if (parts.length === 1 && ['facts', 'write', 'revise'].includes(parts[0])) {
      if (req.method !== 'POST') return json(req, 405, { error: 'POST 로 요청하세요.' });
      return await generate(req, parts[0] as 'facts', d, email, t0);
    }
    return json(req, 404, { error: '없는 주소입니다.' });
  } catch (err) {
    if (err instanceof PostError) return json(req, err.status, { error: err.message });
    console.error('[postfy]', err);
    return json(req, 502, { error: '글 저장소가 응답하지 않습니다. 잠시 뒤 다시 시도하세요.' });
  }
}

async function posts(req: Request, url: URL, [, id, act]: string[], { store }: PostApiDeps, by: string): Promise<Response> {
  if (!store) throw new PostError(503, '글 저장소 설정이 없습니다. 관리자에게 알려 주세요.');
  const m = req.method;
  if (!id) {
    if (m === 'POST') return json(req, 201, await createPost(store, (await bodyOf<{ post: Post }>(req, POST_MAX)).post, by));
    if (m !== 'GET') return json(req, 405, { error: '없는 요청입니다.' });
    const g = (k: string) => url.searchParams.get(k) || undefined;
    const status = g('status');
    const types = g('type')?.split(',').filter(isReadyType);
    return json(req, 200, await listPosts(store, {
      status: status && Object.hasOwn(STATUS_NAME, status) ? (status as PostStatus) : undefined,
      types, q: g('q')?.slice(0, 60), page: Math.max(0, Math.min(9999, Math.trunc(Number(g('page')) || 0))), trash: g('trash') === '1',
    }));
  }
  if (!UUID.test(id)) throw new PostError(404, '글이 없습니다. 목록을 새로고침하세요.');
  if (!act && m === 'GET') return json(req, 200, await readPost(store, id));
  if (!act && m === 'PUT') {
    const b = await bodyOf<{ post: Post; updatedAt: string }>(req, POST_MAX);
    return json(req, 200, await savePost(store, id, b.post, b.updatedAt, by));
  }
  if (!act && m === 'DELETE') return await trashPost(store, id, by), json(req, 200, { ok: true });
  if (act === 'restore' && m === 'POST') return await restorePost(store, id, by), json(req, 200, { ok: true });
  if (act === 'approve' && m === 'POST') return json(req, 200, await approvePost(store, id, (await bodyOf<{ updatedAt: string }>(req, 1000)).updatedAt, by));
  return json(req, 404, { error: '없는 주소입니다.' });
}

async function generate(req: Request, kind: 'facts' | 'write' | 'revise', d: PostApiDeps, email: string, t0: number): Promise<Response> {
  const body = await bodyOf<never>(req, GEN_MAX);
  const bad = kind === 'facts' ? validateFactsRequest(body) : kind === 'write' ? validateWriteRequest(body) : validateReviseRequest(body);
  if (bad) return json(req, 400, { error: bad });
  if (!d.mock) {
    const blocked = await budgetBlock(d.ops);
    if (blocked) return json(req, 429, { error: blocked, budgetBlocked: true });
    if (!d.hasKey()) return json(req, 500, { error: 'API 키가 없습니다. 관리자에게 등록을 요청하세요.' });
  }
  const type = (body as { type: ReadyType }).type;
  const cfg = (effort: RunConfig['effort'], maxTokens: number): RunConfig => ({ model: d.model, effort, maxTokens, timeLimitMs: d.timeLimitMs && Math.max(20_000, d.timeLimitMs - (Date.now() - t0)) });
  /** 관리 화면의 이름 — 고객사 이름은 넣지 않는다 */
  const product = kind === 'facts' ? POST_TYPES[type].name : `${POST_TYPES[type].name} · ${subjectOf((body as { facts: PostFacts }).facts)}`;

  return sse(req, async (send, signal) => {
    if (d.mock) {
      const b = body as WriteRequest;
      const v = kind === 'facts' ? d.mock.facts(body) : kind === 'revise' ? d.mock.revise(body) : b.part === 'main' ? d.mock.main(b) : d.mock.social(b);
      send({ type: 'status', message: '예시 결과를 만드는 중…' });
      await new Promise((ok) => setTimeout(ok, 400));
      send({ type: 'text', text: JSON.stringify(v) });
      return send({ type: 'done', stopReason: 'end_turn', usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, costUsd: 0 }, model: 'mock' });
    }
    const action: RunInfo['action'] = kind === 'write' ? ((body as WriteRequest).part === 'main' ? 'post-main' : 'post-social') : `post-${kind}`;
    const run = trackRun(d.ops, { email, action, product, channel: 'postfy' }, (e: StreamEvent) => {
      if (e.type === 'done') console.log(`[${action}] ${((Date.now() - t0) / 1000).toFixed(1)}s $${e.usage.costUsd} out=${e.usage.output}`);
      send(e);
    });
    try {
      if (kind === 'facts') await runJson(d.client(), cfg('low', 8000), factsSchema(type), factsMessages(body), (v) => readFacts(type, v), run.send, signal);
      else if (kind === 'revise') {
        const id = (body as ReviseRequest).section.id;
        const table = !!POST_TYPES[type].sections.find((s) => s.id === id)?.table;
        await runJson(d.client(), cfg('low', 4000), sectionSchema(id, table), reviseMessages(body, await d.rules(type)), (v) => readSection(id, v, table), run.send, signal);
      } else {
        const msg = writeMessages(body, await d.rules(type));
        if ((body as WriteRequest).part === 'main') await runJson(d.client(), cfg('medium', 16000), mainSchema(type), msg, (v) => readMain(type, v), run.send, signal);
        else await runJson(d.client(), cfg('low', 8000), socialSchema(type, wants(body)), msg, (v) => readSocial(type, v, wants(body)), run.send, signal);
      }
      await run.finish(signal.aborted);
    } catch (err) {
      const u = usageOfError(err);
      await run.finish(signal.aborted, { message: describeError(err), costUsd: u.usage?.costUsd, model: u.model });
      throw err;
    }
  });
}
