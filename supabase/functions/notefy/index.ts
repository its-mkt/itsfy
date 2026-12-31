// Notefy API (Supabase Edge Function, Deno) — its.itket.com/itsfy/notefy 화면이 부르는 서버
// - 받아쓴 글을 문서로 정리하는 일만 한다. 녹음 파일은 받지 않고, 글도 저장하지 않는다
// - 처리는 모두 core/note/api.ts (로컬 서버 server/note.ts 와 같은 코드). 로그인·권한·월 상한·API 키는 함수 pagefy 와 같다
// - core/·shared/ 는 yarn build:function 이 만든다 (직접 고치지 않는다)
import Anthropic from '@anthropic-ai/sdk';
import { emailOf, roleOf, tokenOf } from './core/edge.ts';
import { handleNote } from './core/note/api.ts';
import { opsConfigFrom } from './core/ops.ts';

const OPS = opsConfigFrom((k) => Deno.env.get(k));
let client: Anthropic | null = null;

Deno.serve((req) =>
  handleNote(req, {
    identify: async (r) => {
      const token = tokenOf(r);
      return { role: await roleOf(token), email: emailOf(token) };
    },
    ops: OPS,
    client: () => (client ??= new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })),
    hasKey: () => !!Deno.env.get('ANTHROPIC_API_KEY'),
    model: Deno.env.get('NOTEFY_MODEL') || 'claude-opus-5-6',
    timeLimitMs: 140_000,
  }),
);
