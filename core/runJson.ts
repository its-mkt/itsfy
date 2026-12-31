// Claude 에게 JSON 을 받아 검사한다. 틀리면 한 번만 다시 (Postfy·Notefy 공용, Node·Deno 공용)
import type Anthropic from '@anthropic-ai/sdk';
import type { StreamEvent, UsageInfo } from '../shared/types.ts';
import { type RunConfig, runClaude } from './run.ts';

const jsonFormat = (schema: Record<string, unknown>) => ({ type: 'json_schema' as const, schema });

const plus = (a: UsageInfo | undefined, b: UsageInfo): UsageInfo =>
  a ? { input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheWrite: a.cacheWrite + b.cacheWrite, costUsd: Math.round((a.costUsd + b.costUsd) * 1000) / 1000 } : b;

/** read: 맞으면 정리한 값, 틀리면 이유. 화면에는 완성된 JSON 을 text 이벤트 한 번으로 보낸다 */
export async function runJson<T extends object>(client: Anthropic, cfg: RunConfig, schema: Record<string, unknown>, msg: { system: Anthropic.Beta.BetaTextBlockParam[]; messages: Anthropic.Beta.BetaMessageParam[] }, read: (v: never) => T | string, send: (e: StreamEvent) => void, signal: AbortSignal) {
  let usage: UsageInfo | undefined;
  const t0 = Date.now();
  /** 다시 만들 때는 남은 시간만 (함수 150초 제한) */
  const left = () => (cfg.timeLimitMs ? cfg.timeLimitMs - (Date.now() - t0) : 0);
  for (let attempt = 0; ; attempt++) {
    let buf = '';
    let done: Extract<StreamEvent, { type: 'done' }> | undefined;
    let failed = false;
    try {
      await runClaude(client, { ...cfg, timeLimitMs: left(), format: jsonFormat(schema) }, msg.system, msg.messages, (e) => {
        if (e.type === 'text') buf += e.text;
        else if (e.type === 'done') done = e;
        else if (e.type === 'error') {
          failed = true;
          send({ ...e, usage: e.usage ? plus(usage, e.usage) : usage });
        } else if (e.type === 'status') send(e);
      }, signal);
    } catch (err) {
      // 첫 시도에 쓴 비용도 오류에 더해 알린다
      const u = (err as { usage?: UsageInfo } | null)?.usage;
      if (usage && err && typeof err === 'object') Object.assign(err, { usage: u ? plus(usage, u) : usage });
      throw err;
    }
    if (failed || !done) return;
    usage = plus(usage, done.usage);
    const fail = (m: string) => send({ type: 'error', message: m, usage, model: done!.model });
    if (done.stopReason === 'max_tokens') return fail('결과가 너무 길어 중간에 끊겼습니다. 넣은 내용을 줄여 다시 시도하세요.');
    let why: string;
    try {
      const v = read(JSON.parse(buf) as never);
      if (typeof v !== 'string') {
        send({ type: 'text', text: JSON.stringify(v) });
        send({ ...done, usage });
        return;
      }
      why = v;
    } catch {
      why = 'JSON 형식이 아님';
    }
    if (cfg.timeLimitMs && left() < 20_000) return fail(`결과 형식이 맞지 않는데 다시 만들 시간이 없습니다 (${why}). 잠시 뒤 다시 시도하세요.`);
    if (attempt >= 1) return fail(`결과 형식이 맞지 않아 두 번 만들었지만 실패했습니다 (${why}). 잠시 뒤 다시 시도하세요.`);
    console.warn(`[json] 결과 형식이 맞지 않아 다시 요청: ${why}`);
    send({ type: 'status', message: '결과 형식이 맞지 않아 한 번 더 만드는 중…' });
  }
}
