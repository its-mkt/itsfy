import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { unknownNumbers } from '../shared/postCheck';
import { POST_RULE_NAMES, ruleProblems } from '../core/post/ruleFiles';

const read = (n: string) => fs.readFileSync(`rules/postfy/${n}.md`, 'utf8');

it('순서를 세는 숫자는 모델명으로 보지 않는다', () => {
  expect(unknownNumbers('NAS 2차 백업, NAS 12단계 점검', '')).toEqual([]);
  expect(unknownNumbers('RTX 5090 과 NAS 420을', '')).toEqual(['RTX 5090', 'NAS 420']);
});

describe('Postfy 규칙 파일', () => {
  it.each(POST_RULE_NAMES)('%s.md 는 바로 쓸 수 있다', (n) => expect(ruleProblems(n, read(n))).toEqual([]));
  it('문구를 고치거나 메모장으로 저장해도 괜찮다', () => {
    expect(ruleProblems('tech', `\uFEFF${read('tech').replace(/\n/g, '\r\n')}\r\n- 문장은 더 짧게 쓴다.`)).toEqual([]);
  });
  it('쓰면 안 되는 파일을 알린다', () => {
    expect(ruleProblems('case', '')[0]).toContain('거의 없습니다');
    expect(ruleProblems('case', `${read('case')}\uFFFD`)[0]).toContain('UTF-8');
    expect(ruleProblems('case', read('case').replace(/^- faq/m, '- 질문'))[0]).toContain('faq');
    expect(ruleProblems('tech', read('tech').replace(/^- body-1/m, '- 본문'))[0]).toContain('body-1');
    expect(ruleProblems('common', read('common').replaceAll('{{고객사}}', '고객사'))[0]).toContain('실명');
  });
});
