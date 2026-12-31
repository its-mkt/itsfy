// Supabase 함수 공용 — 로그인 권한·CORS·SSE (pagefy·postfy 함수가 같이 쓴다. Deno·node 전용 기능 금지)
import type { StreamEvent } from '../shared/types.ts';
import { describeError, usageOfError } from './run.ts';

const ALLOWED_ORIGINS = ['https://its.itket.com', 'http://localhost:4000', 'http://localhost:1101'];
/** 광고 인사이트 수집기 웹앱 (권한 판정: admins·members 명단) */
const ROLE_URL = 'https://script.google.com/macros/s/AKfycbzQS9yMlp9L_eRaH77QWLsY6GOY7L5hyRk1fkuaAHg8GvJmHHwhPRgr2zWldgbX5-cNcg/exec';
export const ALLOWED_ROLES = new Set(['admin', 'manager', 'member']);

export const tokenOf = (req: Request) => (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');

/** 기록용: 토큰 안의 이메일 (권한은 whoami 로 이미 확인함 — 여기서는 누가 했는지 남기는 데만) */
export function emailOf(token: string) {
  try {
    return (JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { email?: string }).email || '?';
  } catch {
    return '?';
  }
}

// 같은 토큰으로 요청이 여러 번 오므로 권한 확인 결과를 잠깐 기억한다
const roleCache = new Map<string, { role: string; at: number }>();
export async function roleOf(token: string): Promise<string> {
  if (!token) return 'guest';
  const hit = roleCache.get(token);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.role;
  try {
    const r = await fetch(`${ROLE_URL}?whoami=1&access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return 'unknown'; // 웹앱 오류는 기억하지 않는다 (5분간 "로그인 만료"로 굳지 않게)
    const j = (await r.json()) as { role?: string };
    const role = j.role || 'invalid';
    if (roleCache.size > 500) roleCache.clear();
    roleCache.set(token, { role, at: Date.now() });
    return role;
  } catch {
    return 'unknown';
  }
}

const WHY: Record<string, string> = {
  guest: '회사 계정으로 로그인해야 쓸 수 있습니다.',
  invalid: '로그인이 만료됐습니다. 새로고침한 뒤 다시 로그인하세요.',
  pending: '계정 승인을 기다리는 중입니다. 관리자가 승인하면 쓸 수 있습니다.',
  none: '아직 사용 승인을 요청하지 않은 계정입니다. 계정 관리 화면(광고 인사이트)에서 승인을 요청하세요.',
  rejected: '승인 요청이 거절된 계정입니다. 마케팅팀 관리자에게 문의하세요.',
  revoked: '사용 권한이 해제된 계정입니다. 마케팅팀 관리자에게 문의하세요.',
  unknown: '권한을 확인하지 못했습니다. 잠시 뒤 다시 시도하세요.',
};
/** 쓸 수 없는 역할이면 거절 응답, 쓸 수 있으면 null */
export const deny = (req: Request, role: string): Response | null =>
  ALLOWED_ROLES.has(role) ? null : json(req, role === 'guest' || role === 'invalid' ? 401 : 403, { error: WHY[role] || '승인된 회사 계정만 쓸 수 있습니다.', role });

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    Vary: 'Origin',
  };
}

export const json = (req: Request, status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8' } });

export function sse(req: Request, work: (send: (e: StreamEvent) => void, signal: AbortSignal) => Promise<void>) {
  const ac = new AbortController();
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: StreamEvent) => {
        try {
          controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
        } catch {
          // 화면이 연결을 끊음
        }
      };
      try {
        await work(send, ac.signal);
      } catch (err) {
        if (!ac.signal.aborted) send({ type: 'error', message: describeError(err), ...usageOfError(err) });
      } finally {
        try {
          controller.close();
        } catch {
          // 이미 닫힘
        }
      }
    },
    cancel() {
      ac.abort(); // 화면에서 취소하면 Claude 요청도 끊는다
    },
  });
  return new Response(body, { headers: { ...corsHeaders(req), 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform' } });
}
