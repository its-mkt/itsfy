// Notefy 로컬 API (/api/note/*) — 처리는 배포용 Supabase 함수와 같은 core/note/api.ts. 여기서는 로컬 설정만 넣는다
import { handleNote } from '../core/note/api.ts';
import { type NoteDoc, type NoteRequest, type Paper, type Report, type ReportChange, type ReviewRequest, isReportKind, sectionsOf, spokenLines } from '../shared/note.ts';
import { readPaper } from '../core/note/report.ts';
import { bridge } from './bridge.ts';
import { getClient } from './claude.ts';

/** MOCK=1 — 받아쓴 글의 문장을 그대로 나눠 담아 화면 흐름만 확인한다 (비용 없음, 정리 품질과 무관) */
function mockDoc({ kind, transcript }: NoteRequest): NoteDoc | Paper {
  if (isReportKind(kind)) return mockReport(kind, transcript);
  const s = transcript.replace(/\[[\d:]+\]/g, '').split(/(?<=[.?!])\s+/).map((x) => x.trim()).filter(Boolean);
  const has = (re: RegExp) => s.filter((x) => re.test(x));
  return {
    title: `(예시) ${(s[0] ?? '').slice(0, 24)}`, overview: s.slice(0, 2).join(' '), topics: [{ heading: '말한 내용', points: s.slice(0, 12) }],
    decisions: has(/결정|하기로/), todos: has(/주세요|까지/).map((task) => ({ task, owner: /\{\{이름\d+\}\}/.exec(task)?.[0] ?? '', due: '' })), open: has(/아직|확인/),
  };
}

function mockReport(kind: Paper['kind'], transcript: string): Paper {
  const said = [...spokenLines(transcript)].flatMap(([at, s]) => s.split(/(?<=[.?!])\s+/).filter(Boolean).map((text) => ({ text, at: [at] })));
  const one = (l: { text: string; at: string[] }, i: number) => ({ head: kind === 'aitft' ? '' : `(예시) 주제 ${i + 1}`, lines: [l] });
  const has = (re: RegExp) => said.filter((l) => re.test(l.text));
  const some = (role: string, a: number, b: number) => said.slice(a, b).map((l, i) => ({ role, head: role === 'card' || role === 'row' ? `(예시) ${i + 1}` : '', lines: [l] }));
  const r = readPaper(kind === 'circle' ? {
    title: '(예시) 강연 주제', sub: '(예시) 다룬 내용', closing: said.slice(-2), checks: [],
    topics: [{ head: '(예시) 카드가 있는 주제', cols: [], entries: [...some('text', 0, 1), ...some('card', 1, 5)] }, { head: '(예시) 표가 있는 주제', cols: ['구분', '내용'], entries: [...some('text', 5, 6), ...some('row', 6, 9), ...some('note', 9, 10)] }],
  } : {
    overview: said.slice(0, 3).map(one), decisions: has(/결정|하기로/).map(one),
    tasks: has(/주세요|까지|할게요|하겠습니다/).map((l, i) => ({ phase: i % 2 ? '실행' : '기획', ...l, owner: i ? '마케팅팀' : (/\{\{이름\d+\}\}/.exec(l.text)?.[0] ?? ''), due: '' })),
    doing: has(/하고 있|중입니다/).map(one), next: has(/나중|다음 달|내년/).map(one), checks: ['(예시) 받아쓰기가 틀렸을 수 있는 말'],
  }, kind, transcript);
  if (typeof r === 'string') throw new Error(r);
  return r;
}
/** 고침·뺌·더함을 하나씩 낸다 */
function mockReview({ report }: ReviewRequest): { changes: ReportChange[] } {
  if (report.kind === 'circle') return mockCircleReview(report);
  const r: Report = report;
  const base = { head: '', text: '', phase: '기획' as const, owner: '', due: '', at: [] };
  const line = r.overview[0]?.lines[0];
  const task = r.tasks[0];
  return {
    changes: [
      ...(line ? [{ ...base, id: 'v1', part: 'overview' as const, kind: 'fix' as const, target: line.id, text: `(예시로 고침) ${line.text}`, at: line.at, why: '(예시) 뜻이 드러나게 고침' }] : []),
      ...(r.overview[1] ? [{ ...base, id: 'v2', part: 'overview' as const, kind: 'remove' as const, target: r.overview[1].id, why: '(예시) 다른 항목과 겹침' }] : []),
      ...(task ? [{ ...base, id: 'v3', part: 'tasks' as const, kind: 'fix' as const, target: task.id, phase: '실행' as const, text: task.text, owner: task.owner, due: '다음 주', why: '(예시) 기한을 말함' }] : []),
      { ...base, id: 'v4', part: 'next', kind: 'add', target: '', head: '(예시) 새 주제', text: '(예시) 빠진 내용', why: '(예시) 받아쓴 글에 있는데 빠짐' },
    ],
  };
}
function mockCircleReview(r: Extract<Paper, { kind: 'circle' }>): { changes: ReportChange[] } {
  const base = { head: '', text: '', phase: '기획' as const, owner: '', due: '', at: [] };
  const [a, b] = sectionsOf(r);
  return { changes: [
    { ...base, id: 'v1', part: a.part, kind: 'fix', target: a.part, text: '(예시) 고친 주제 제목', why: '(예시) 제목이 모호함' },
    { ...base, id: 'v2', part: a.part, kind: 'remove', target: a.entries[1].id, why: '(예시) 겹치는 카드' },
    { ...base, id: 'v3', part: b.part, kind: 'add', target: '', head: '(예시) 더한 줄', text: '(예시) 빠진 내용', why: '(예시) 표에서 빠짐' },
  ] };
}

export const noteRouter = (hasKey: () => boolean) =>
  bridge((req) =>
    handleNote(req, {
      identify: async () => ({ role: 'admin', email: 'local' }),
      ops: null, client: getClient, hasKey, model: process.env.NOTEFY_MODEL || 'claude-opus-5-6', timeLimitMs: 0,
      mock: process.env.MOCK === '1' ? { doc: mockDoc, review: mockReview } : undefined,
    }),
  );
