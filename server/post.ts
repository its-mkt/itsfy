// Postfy 로컬 API (/api/post/*) — 처리는 배포용 Supabase 함수와 같은 core/post/api.ts. 여기서는 express 와 잇기만 한다
// 로컬은 로그인이 없고(이 PC 에서만 열림 — server/index.ts), 글은 .tmp/postfy.json 에 저장한다
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { type PostApiDeps, handlePost } from '../core/post/api.ts';
import { getClient } from './claude.ts';
import { fileStore } from './postStore.ts';
import { mockFacts, mockMain, mockRevise, mockSocial } from './postMock.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RULES_DIR = path.join(ROOT, 'rules', 'postfy');
const MOCK = process.env.MOCK === '1';
const rule = (n: string) => fs.readFileSync(path.join(RULES_DIR, `${n}.md`), 'utf8');

export function postRouter(hasKey: () => boolean) {
  const deps: PostApiDeps = {
    identify: async () => ({ role: 'admin', email: 'local' }),
    store: fileStore(process.env.POSTFY_FILE || path.join(ROOT, '.tmp', MOCK ? 'postfy-mock.json' : 'postfy.json')),
    ops: null,
    // 매번 읽는다 — 규칙을 고치면 다음 생성부터 바로 반영
    rules: async (type) => ({ common: rule('common'), type: rule(type) }),
    rulesAt: async () => new Date(Math.max(...fs.readdirSync(RULES_DIR).map((f) => fs.statSync(path.join(RULES_DIR, f)).mtimeMs))).toISOString(),
    client: getClient,
    hasKey,
    model: process.env.POSTFY_MODEL || 'claude-opus-5-6',
    timeLimitMs: 0,
    mock: MOCK ? { facts: mockFacts, main: mockMain, social: mockSocial, revise: mockRevise } : undefined,
  };
  const r = express.Router();
  r.use(express.raw({ type: 'application/json', limit: '4mb' }), async (req, res) => {
    // 다른 사이트가 이 PC 의 서버를 부르지 못하게 JSON 요청만 (브라우저가 먼저 허락을 묻는 형식이라 막힌다)
    if (req.method === 'POST' && !req.is('application/json')) return void res.status(415).json({ error: 'JSON 요청만 받습니다.' });
    const body = Buffer.isBuffer(req.body) && req.body.length ? new Uint8Array(req.body) : undefined;
    const out = await handlePost(new Request(`http://localhost${req.originalUrl}`, { method: req.method, headers: { 'content-type': 'application/json' }, body }), deps);
    res.writeHead(out.status, Object.fromEntries([...out.headers].filter(([k]) => !k.startsWith('access-control'))));
    const reader = out.body?.getReader();
    if (!reader) return void res.end();
    res.on('close', () => void reader.cancel().catch(() => {})); // 화면에서 취소하면 Claude 요청도 끊는다
    for (let c = await reader.read(); !c.done; c = await reader.read()) res.write(c.value);
    res.end();
  });
  return r;
}
