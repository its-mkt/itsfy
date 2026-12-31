// Postfy 규칙 읽기: 공유 폴더 원본을 매번 읽는다 (고치면 다음 생성부터 바로 반영). 못 읽거나 깨진 파일은 저장소 사본(rules/postfy/)을 쓴다
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { POST_RULES_DIR, POST_RULE_NAMES, cleanRule, ruleProblems } from '../core/post/ruleFiles.ts';

const COPY = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'rules', 'postfy');
const dir = () => process.env.POSTFY_RULES_DIR || POST_RULES_DIR;

function read(name: string): { text: string; at: number; copy: boolean } {
  const file = path.join(dir(), `${name}.md`);
  try {
    const text = fs.readFileSync(file, 'utf8');
    const bad = ruleProblems(name, text);
    if (!bad.length) return { text: cleanRule(text), at: fs.statSync(file).mtimeMs, copy: false };
    console.warn(`[postfy] ${name}.md 대신 사본을 씁니다 — ${bad.join(' ')}`);
  } catch {
    // 공유 폴더에 접근할 수 없거나 파일이 없음
  }
  const mine = path.join(COPY, `${name}.md`);
  return { text: cleanRule(fs.readFileSync(mine, 'utf8')), at: fs.statSync(mine).mtimeMs, copy: true };
}

export const postRule = (name: string) => read(name).text;
/** 화면에 보일 상태 — 마지막 수정 시각과, 원본 대신 사본을 쓰는 파일 */
export function postRulesInfo(): { at: string; copies: string[] } {
  const all = POST_RULE_NAMES.map((name) => ({ name, ...read(name) }));
  return { at: new Date(Math.max(...all.map((r) => r.at))).toISOString(), copies: all.filter((r) => r.copy).map((r) => `${r.name}.md`) };
}
