// Postfy API (Supabase Edge Function, Deno) — its.itket.com/itsfy/postfy 화면이 부르는 서버
// - 처리는 모두 core/post/api.ts (로컬 서버 server/post.ts 와 같은 코드). 여기서는 환경변수·규칙 읽기만 잇는다
// - 로그인·권한·월 상한·API 키는 함수 pagefy 와 같다 (core/edge.ts · core/ops.ts, 비밀값 ANTHROPIC_API_KEY)
// - 규칙: 저장소 main 의 rules/postfy/*.md 를 10분간 기억. 못 읽으면 배포할 때 함께 묶은 사본(rules.ts)
// - core/·shared/·rules.ts 는 yarn build:function 이 만든다 (직접 고치지 않는다)
import Anthropic from '@anthropic-ai/sdk';
import { emailOf, roleOf, tokenOf } from './core/edge.ts';
import { opsConfigFrom } from './core/ops.ts';
import { handlePost } from './core/post/api.ts';
import type { PostRules } from './core/post/prompt.ts';
import { restStore } from './core/post/store.ts';
import type { ReadyType } from './shared/post.ts';
import { RULES } from './rules.ts';

const OPS = opsConfigFrom((k) => Deno.env.get(k));
const store = OPS && restStore(OPS);

const cache = new Map<string, { text: string; at: number }>();
async function rule(name: string): Promise<string> {
  const hit = cache.get(name);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.text;
  try {
    const r = await fetch(`https://raw.githubusercontent.com/its-mkt/itsfy/main/rules/postfy/${name}.md`, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
    if (!r.ok) throw new Error(`${r.status}`);
    const text = await r.text();
    cache.set(name, { text, at: Date.now() });
    return text;
  } catch (err) {
    console.warn(`[postfy] 규칙 ${name} 을 GitHub 에서 못 읽어 사본을 씁니다`, (err as Error).message);
    return hit?.text ?? RULES[name];
  }
}
const rules = async (type: ReadyType): Promise<PostRules> => {
  const [common, own] = await Promise.all([rule('common'), rule(type)]);
  return { common, type: own };
};
const rulesAt = () =>
  fetch('https://api.github.com/repos/its-mkt/itsfy/commits?path=rules/postfy&per_page=1', { headers: { 'User-Agent': 'pagefy' }, signal: AbortSignal.timeout(5_000) })
    .then(async (c) => ((await c.json()) as { commit?: { committer?: { date?: string } } }[])[0]?.commit?.committer?.date ?? null)
    .then((at) => ({ at, copies: [] as string[] }));

let client: Anthropic | null = null;

Deno.serve((req) =>
  handlePost(req, {
    identify: async (r) => {
      const token = tokenOf(r);
      return { role: await roleOf(token), email: emailOf(token) };
    },
    store, ops: OPS, rules, rulesAt,
    client: () => (client ??= new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })),
    hasKey: () => !!Deno.env.get('ANTHROPIC_API_KEY'),
    model: Deno.env.get('POSTFY_MODEL') || 'claude-opus-5-6',
    timeLimitMs: 140_000,
  }),
);
