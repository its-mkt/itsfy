// Notefy 서버 한 벌 — Supabase 함수(notefy)와 로컬 서버(/api/note)가 같은 처리를 쓴다
// 녹음 파일은 받지 않는다 (받아쓰기는 브라우저 안에서). 받아쓴 글도 저장하지 않고 정리한 결과만 돌려준다
import type Anthropic from '@anthropic-ai/sdk';
import { type NoteDoc, type NoteHealth, type NoteRequest, type Paper, type ReportChange, type ReviewRequest, NOTE_KINDS, isReportKind } from '../../shared/note.ts';
import { corsHeaders, deny, json, sse } from '../edge.ts';
import { type OpsConfig, budgetBlock, getBudget, trackRun } from '../ops.ts';
import { describeError, usageOfError } from '../run.ts';
import { runJson } from '../runJson.ts';
import { docMessages, docSchema, readDoc, validateNoteRequest } from './doc.ts';
import { readPaper, readReview, reportMessages, schemaOf, reviewMessages, reviewSchema, validateReviewRequest } from './report.ts';

export interface NoteApiDeps {
  identify: (req: Request) => Promise<{ role: string; email: string }>;
  ops: OpsConfig | null;
  client: () => Anthropic;
  hasKey: () => boolean;
  model: string;
  /** 요청 하나의 시간 제한 (0 = 없음) */
  timeLimitMs: number;
  /** MOCK=1 — Claude 대신 예시 */
  mock?: { doc: (b: NoteRequest) => NoteDoc | Paper; review: (b: ReviewRequest) => { changes: ReportChange[] } };
}

export async function handleNote(req: Request, d: NoteApiDeps): Promise<Response> {
  const t0 = Date.now();
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req) });
  const path = new URL(req.url).pathname.replace(/^.*\/(?:notefy|note)(?=\/|$)/, '').replace(/^\/|\/$/g, '');
  const { role, email } = await d.identify(req);
  const no = deny(req, role);
  if (no) return no;
  if (path === 'health' && req.method === 'GET') {
    const h: NoteHealth = { ok: true, mock: !!d.mock, hasKey: d.hasKey(), model: d.model, budget: d.ops ? await getBudget(d.ops).catch(() => undefined) : undefined };
    return json(req, 200, h);
  }
  if (path !== 'doc' && path !== 'review') return json(req, 404, { error: '없는 주소입니다.' });
  if (req.method !== 'POST') return json(req, 405, { error: 'POST 로 요청하세요.' });

  const text = await req.text();
  if (text.length > 400_000) return json(req, 400, { error: '받아쓴 글이 너무 깁니다. 내용을 줄이세요.' });
  let body: NoteRequest | ReviewRequest;
  try {
    body = JSON.parse(text) as NoteRequest | ReviewRequest;
  } catch {
    return json(req, 400, { error: '요청 본문을 읽지 못했습니다.' });
  }
  const bad = path === 'review' ? validateReviewRequest(body as ReviewRequest) : validateNoteRequest(body as NoteRequest);
  if (bad) return json(req, 400, { error: bad });
  const mock = d.mock;
  if (!mock) {
    const blocked = await budgetBlock(d.ops);
    if (blocked) return json(req, 429, { error: blocked, budgetBlocked: true });
    if (!d.hasKey()) return json(req, 500, { error: 'API 키가 없습니다. 관리자에게 등록을 요청하세요.' });
  }

  return sse(req, async (send, signal) => {
    if (mock) {
      send({ type: 'status', message: '예시 결과를 만드는 중…' });
      await new Promise((ok) => setTimeout(ok, 400));
      send({ type: 'text', text: JSON.stringify(path === 'review' ? mock.review(body as ReviewRequest) : mock.doc(body as NoteRequest)) });
      return send({ type: 'done', stopReason: 'end_turn', usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, costUsd: 0 }, model: 'mock' });
    }
    // 관리 화면에는 녹음 종류만 남긴다 (제목·내용은 남기지 않는다)
    const run = trackRun(d.ops, { email, action: path === 'review' ? 'note-review' : 'note-doc', product: NOTE_KINDS[body.kind].name, channel: 'notefy' }, send);
    try {
      const timeLimitMs = d.timeLimitMs && Math.max(20_000, d.timeLimitMs - (Date.now() - t0));
      const cfg = { model: d.model, effort: 'low' as const, maxTokens: 16_000, timeLimitMs };
      if (path === 'review') {
        const b = body as ReviewRequest;
        await runJson(d.client(), { ...cfg, effort: 'medium' }, reviewSchema, reviewMessages(b), (v) => readReview(v, b), run.send, signal);
      } else {
        const b = body as NoteRequest;
        const { kind } = b;
        if (isReportKind(kind)) await runJson(d.client(), { ...cfg, effort: 'medium' }, schemaOf(kind), reportMessages(b, kind), (v) => readPaper(v, kind, b.transcript), run.send, signal);
        else await runJson(d.client(), cfg, docSchema, docMessages(b), (v) => readDoc(v), run.send, signal);
      }
      await run.finish(signal.aborted);
    } catch (err) {
      const u = usageOfError(err);
      await run.finish(signal.aborted, { message: describeError(err), costUsd: u.usage?.costUsd, model: u.model });
      throw err;
    }
  });
}
