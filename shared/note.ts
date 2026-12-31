// Notefy — 녹음을 문서로 (화면·로컬 서버·Supabase 함수 공용)
import type { BudgetInfo } from './ops.ts';

/** 정해진 양식으로 내는 회의 보고서 — 나머지 종류는 자유 양식 문서(NoteDoc) */
export const REPORT_KINDS = {
  keyword: { name: '키워드 TFT', hint: '제품군별 광고 키워드 회의를 회의 보고서 양식으로 정리합니다.', file: '키워드_TFT', tasks: '후속 업무' },
  aitft: { name: 'ITS AI TFT', hint: 'AI TFT 회의를 회의 보고서 양식으로 정리하고 팀즈 공지문도 만듭니다.', file: 'ITS_AI_TFT', tasks: '액션 아이템 (Action Items)' },
  team: { name: '마케팅팀 팀 미팅', hint: '팀 미팅을 회의 보고서 양식으로 정리합니다. 후속 업무를 담당 부서별로 묶습니다.', file: '마케팅_팀미팅', tasks: '광고 분석 시트 기반 후속 업무' },
  circle: { name: '이너서클', hint: '교육·강연 내용을 주제별로 정리해 이너서클 회의록 양식으로 만듭니다.', file: '이너서클_회의록', tasks: '' },
} as const;
export type ReportKind = keyof typeof REPORT_KINDS;
/** 후속 업무 표가 있는 회의 — 이너서클만 모양이 다르다(Circle) */
export type TaskKind = Exclude<ReportKind, 'circle'>;
export const isReportKind = (v: unknown): v is ReportKind => typeof v === 'string' && Object.hasOwn(REPORT_KINDS, v);

export const NOTE_KINDS = {
  ...REPORT_KINDS,
  meeting: { name: '회의', hint: '결정한 것과 할 일을 중심으로 정리합니다.' },
  call: { name: '통화', hint: '상대가 요청한 것과 답할 것을 중심으로 정리합니다.' },
  interview: { name: '인터뷰', hint: '묻고 답한 내용을 주제별로 정리합니다.' },
  memo: { name: '메모', hint: '혼자 말한 내용을 주제별로 정리합니다.' },
} as const;
export type NoteKind = keyof typeof NOTE_KINDS;
export type DocKind = Exclude<NoteKind, ReportKind>;
export const isNoteKind = (v: unknown): v is NoteKind => typeof v === 'string' && Object.hasOwn(NOTE_KINDS, v);

/** 받아쓴 글 최대 길이 — 2시간 녹음이 4~5만 자 */
export const TRANSCRIPT_MAX = 80_000;
export const HINT_MAX = 500;

export interface NoteTodo { task: string; owner: string; due: string }
export interface NoteDoc {
  title: string;
  /** 한눈에 보는 요약 2~4문장 */
  overview: string;
  topics: { heading: string; points: string[] }[];
  decisions: string[];
  todos: NoteTodo[];
  /** 정해지지 않았거나 다시 확인할 것 */
  open: string[];
}

/** at: 바탕이 된 발언의 녹음 시각 ('03:20') — 받아쓴 글에 있는 시각만 · hand: 사람이 고치거나 적은 줄 */
export interface ReportLine { id: string; text: string; at: string[]; hand?: boolean }
/** head: 굵은 소제목 (제품군·주제). 없으면 빈 문자열 */
export interface ReportEntry { id: string; head: string; lines: ReportLine[]; hand?: boolean; /** 이너서클에서만 */ role?: Role }
/** 이너서클 묶음의 모양: 설명 글 · 카드 · 두 칸 표의 한 줄 · 핵심 시사점 */
export const ROLES = { text: '설명', card: '카드', row: '표', note: '시사점' } as const;
export type Role = keyof typeof ROLES;
/** owner·due 가 비면 문서에는 [확인 필요] 로 나온다 */
export interface ReportTask extends ReportLine { phase: '기획' | '실행'; owner: string; due: string }
export const ENTRY_PARTS = ['overview', 'decisions', 'doing', 'next'] as const;
export type EntryPart = (typeof ENTRY_PARTS)[number];
export type ReportPart = EntryPart | 'tasks';
/** 문서 목차 순서 */
export const REPORT_PARTS: Record<ReportPart, string> = { overview: '회의 개요', decisions: '의사결정 사항', tasks: '후속 업무', doing: '진행 중인 업무', next: '향후 예정 업무' };
export interface Report extends Record<EntryPart, ReportEntry[]> {
  kind: TaskKind;
  tasks: ReportTask[];
  /** 받아쓰기가 의심스러워 사람이 확인할 말 — 화면에만 보이고 문서에는 넣지 않는다 */
  checks: string[];
}

/** 이너서클 회의록 — 번호 붙은 주제들과 결론. cols: 표가 있을 때 두 칸의 제목 */
export interface CircleTopic { id: string; head: string; cols: string[]; entries: ReportEntry[]; hand?: boolean }
export interface Circle { kind: 'circle'; title: string; sub: string; topics: CircleTopic[]; closing: ReportEntry[]; checks: string[] }
export type Paper = Report | Circle;
export const isCircle = (p: Paper): p is Circle => p.kind === 'circle';

/** 목차 한 칸. 두 양식을 같은 방법으로 훑고 고치기 위한 것 */
export interface Section { part: string; label: string; entries: ReportEntry[]; tasks?: ReportTask[] }
export const sectionsOf = (p: Paper): Section[] =>
  isCircle(p)
    ? [...p.topics.map((t, i) => ({ part: t.id, label: `${i + 1}. ${t.head || '제목 없음'}`, entries: t.entries })), { part: 'closing', label: '결론 및 향후 다짐', entries: p.closing }]
    : (Object.keys(REPORT_PARTS) as ReportPart[]).map((part) => ({ part, label: REPORT_PARTS[part], ...(part === 'tasks' ? { entries: [], tasks: p.tasks } : { entries: p[part] }) }));

/** 검토에서 나온 고칠 곳 하나 */
export interface ReportChange {
  id: string;
  /** 목차 칸 (sectionsOf) — 이너서클은 주제 id 나 closing */
  part: string;
  kind: 'fix' | 'add' | 'remove';
  /** 고치거나 뺄 줄·항목·업무의 id (add 는 빈 문자열) */
  target: string;
  /** add: 넣을 항목의 소제목 */
  head: string;
  text: string;
  phase: '기획' | '실행';
  owner: string;
  due: string;
  why: string;
  at: string[];
}
export interface ReviewRequest { kind: ReportKind; transcript: string; report: Paper }

/** 받아쓴 글의 줄: [녹음 시각] 말 */
export function spokenLines(transcript: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of transcript.matchAll(/^\[((?:\d+:)?\d{1,2}:\d{2})\][ \t]*(.*)$/gm)) out.set(m[1], out.has(m[1]) ? `${out.get(m[1])} ${m[2]}` : m[2]);
  return out;
}

export interface NoteRequest {
  kind: NoteKind;
  /** 이름·연락처를 {{이름1}}·{{연락처1}} 로 가린 글 (src/notefy/lib/mask.ts) */
  transcript: string;
  /** 정리할 때 바라는 점 */
  hint?: string;
}
export interface NoteHealth { ok: true; mock: boolean; hasKey: boolean; model: string; budget?: BudgetInfo }
