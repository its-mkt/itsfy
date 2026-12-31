// Postfy 로컬 API (/api/post/*) — 처리는 배포용 Supabase 함수와 같은 core/post/api.ts. 여기서는 로컬 설정만 넣는다 (express 와 잇기는 bridge.ts)
// 로컬은 로그인이 없고(이 PC 에서만 열림 — server/index.ts), 글은 .tmp/postfy.json 에 저장한다
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type PostApiDeps, handlePost } from '../core/post/api.ts';
import { bridge } from './bridge.ts';
import { getClient } from './claude.ts';
import { postRule, postRulesInfo } from './postRules.ts';
import { fileStore } from './postStore.ts';
import { mockFacts, mockMain, mockRevise, mockSocial } from './postMock.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOCK = process.env.MOCK === '1';

export function postRouter(hasKey: () => boolean) {
  const deps: PostApiDeps = {
    identify: async () => ({ role: 'admin', email: 'local' }),
    store: fileStore(process.env.POSTFY_FILE || path.join(ROOT, '.tmp', MOCK ? 'postfy-mock.json' : 'postfy.json')),
    ops: null,
    // 매번 읽는다 — 규칙을 고치면 다음 생성부터 바로 반영
    rules: async (type) => ({ common: postRule('common'), type: postRule(type) }),
    rulesAt: async () => postRulesInfo(),
    client: getClient,
    hasKey,
    model: process.env.POSTFY_MODEL || 'claude-opus-5-6',
    timeLimitMs: 0,
    mock: MOCK ? { facts: mockFacts, main: mockMain, social: mockSocial, revise: mockRevise } : undefined,
  };
  return bridge((req) => handlePost(req, deps));
}
