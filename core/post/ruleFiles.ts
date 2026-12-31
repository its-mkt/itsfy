// Postfy 글쓰기 규칙 파일 — 이름 목록과 점검 (yarn sync:rules · 로컬 서버 · 테스트 공용)
// 원본은 공유 폴더 B_게시판\postfy\ (Pagefy 규칙과 같은 방식). 담당자가 메모장으로 고치므로, 저장소에 넣기 전에 깨진 파일을 거른다
import { POST_TYPES, type ReadyType, claudeSections } from '../../shared/post.ts';

export const POST_RULES_DIR = '\\\\192.168.1.254\\마케팅팀\\B_게시판\\postfy';
export const POST_RULE_NAMES = ['common', ...(Object.keys(POST_TYPES) as ReadyType[])];
/** 메모장이 붙이는 BOM 을 떼고 줄바꿈을 맞춘다 */
export const cleanRule = (text: string) => text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

/** 이 파일로 글을 만들면 안 되는 이유들. 비면 괜찮다 */
export function ruleProblems(name: string, raw: string): string[] {
  const text = cleanRule(raw);
  if (text.trim().length < 100) return ['내용이 거의 없습니다. 지운 부분을 되돌리세요.'];
  if (/[\uFFFD\0]/.test(text)) return ['글자가 깨졌습니다. 메모장에서 인코딩을 「UTF-8」로 다시 저장하세요.'];
  if (name === 'common') return text.includes('{{고객사}}') ? [] : ['고객사 이름을 {{고객사}} 로 쓰라는 규칙이 없습니다. 실명 보호에 필요하니 되돌리세요.'];
  // 코드는 섹션을 영문 이름(overview, body-1 …)으로 찾는다 → 목록에서 빠지면 그 섹션이 나오지 않는다
  const ids = [...new Set(claudeSections(name as ReadyType).map((s) => s.id.replace(/^body-\d+$/, 'body-1')))];
  const gone = ids.filter((id) => !new RegExp(`^- ${id}(?![\\w-])`, 'm').test(text));
  return gone.length ? [`섹션 이름이 없습니다: ${gone.join(', ')}. 「- 이름」 꼴의 영문 이름은 바꾸거나 지우지 마세요.`] : [];
}
