// 회의 보고서 고치기 — 줄 단위 편집과 검토 제안 적용 (순수 함수)
import { type CircleTopic, type Paper, type ReportChange, type ReportEntry, type ReportLine, type ReportTask, type Role, isCircle, sectionsOf } from '../../../shared/note';

/** 검토 제안 — was: 검토할 때의 글 (그 뒤에 고쳤으면 덮어쓰지 않는다) */
export interface ReviewItem extends ReportChange { was: string; state?: 'done' | 'skip' }

export const newId = () => crypto.randomUUID().slice(0, 8);
export const newTask = (): ReportTask => ({ id: newId(), phase: '기획', text: '', owner: '', due: '', at: [], hand: true });

type Spot = { topic?: CircleTopic; entry?: ReportEntry; line?: ReportLine; task?: ReportTask };
function find(r: Paper, id: string): Spot | null {
  const topic = isCircle(r) && r.topics.find((t) => t.id === id);
  if (topic) return { topic };
  for (const { entries, tasks } of sectionsOf(r)) {
    const task = tasks?.find((t) => t.id === id);
    if (task) return { task };
    for (const entry of entries) {
      if (entry.id === id) return { entry };
      const line = entry.lines.find((l) => l.id === id);
      if (line) return { entry, line };
    }
  }
  return null;
}
/** 목차 한 칸의 묶음을 바꾼다 */
export function setEntries<P extends Paper>(r: P, part: string, entries: ReportEntry[]): P {
  if (!isCircle(r)) return { ...r, [part]: entries };
  return part === 'closing' ? { ...r, closing: entries } : { ...r, topics: r.topics.map((t) => (t.id === part ? { ...t, entries } : t)) };
}
const allText = (e: ReportEntry) => [e.head, ...e.lines.map((l) => l.text)].filter(Boolean).join(' · ');

const taskText = (t: Pick<ReportTask, 'phase' | 'text' | 'owner' | 'due'>) => `[${t.phase}] ${t.text} (담당: ${t.owner || '확인 필요'} / 기한: ${t.due || '확인 필요'})`;
/** 제안이 건드리는 글의 지금 모습. 없어졌으면 null */
export function textNow(r: Paper, c: Pick<ReportChange, 'kind' | 'target'>): string | null {
  if (c.kind === 'add') return '';
  const s = find(r, c.target);
  if (!s) return null;
  if (s.task) return taskText(s.task);
  if (s.line) return s.line.text;
  if (s.topic) return c.kind === 'fix' ? s.topic.head : [s.topic.head, ...s.topic.entries.map(allText)].join(' · ');
  return c.kind === 'fix' ? s.entry!.head : allText(s.entry!);
}
/** 바뀔 글 (보여 주기용) */
export const textNext = (c: ReportChange) => (c.kind === 'remove' ? '' : c.part === 'tasks' ? taskText(c) : c.kind === 'add' && c.head ? `${c.head} · ${c.text}` : c.text);
/** 사람이 고친 곳을 건드리는지 */
export function touchesHand(r: Paper, c: ReportChange): boolean {
  const s = c.target ? find(r, c.target) : null;
  if (!s) return false;
  const inside = (e: ReportEntry) => !!e.hand || e.lines.some((l) => l.hand);
  if (s.topic) return !!s.topic.hand || (c.kind === 'remove' && s.topic.entries.some(inside));
  return !!(s.task?.hand || s.line?.hand || (!s.line && s.entry && (s.entry.hand || (c.kind === 'remove' && s.entry.lines.some((l) => l.hand)))));
}
export const stale = (r: Paper, c: ReviewItem) => textNow(r, c) !== c.was;

/** 제안 하나를 적용한다. 검토한 뒤에 고친 곳이면 null */
export function applyChange<P extends Paper>(r: P, c: ReviewItem): P | null {
  if (stale(r, c)) return null;
  const { phase, text, owner, due, at, part } = c;
  if (isCircle(r) && c.target === part) return { ...r, topics: c.kind === 'remove' ? r.topics.filter((t) => t.id !== part) : r.topics.map((t) => (t.id === part ? { ...t, head: text } : t)) };
  if (!isCircle(r) && part === 'tasks') {
    if (c.kind === 'add') return { ...r, tasks: [...r.tasks, { id: c.id, phase, text, owner, due, at }] };
    return { ...r, tasks: c.kind === 'remove' ? r.tasks.filter((t) => t.id !== c.target) : r.tasks.map((t) => (t.id === c.target ? { ...t, phase, text, owner, due, at: at.length ? at : t.at } : t)) };
  }
  const sec = sectionsOf(r).find((s) => s.part === part);
  if (!sec) return null; // 주제가 그사이 없어짐
  let list = sec.entries;
  if (c.kind === 'add') {
    const same = c.head && list.find((e) => e.head === c.head);
    const line = { id: c.id, text, at };
    const role: Role | undefined = !isCircle(r) ? undefined : !c.head ? 'text' : list.some((e) => e.role === 'row') ? 'row' : 'card';
    if (same) list = list.map((e) => (e === same ? { ...e, lines: [...e.lines, line] } : e));
    else {
      // 같은 모양끼리 붙인다 — 맨 뒤에 넣으면 시사점 뒤에 표가 하나 더 생긴다
      const last = list.map((e) => e.role).lastIndexOf(role);
      const at = last < 0 ? list.length : last + 1;
      list = [...list.slice(0, at), { id: `${c.id}-e`, head: c.head, lines: [line], ...(role && { role }) }, ...list.slice(at)];
    }
  } else {
    list = list
      .filter((e) => c.kind !== 'remove' || e.id !== c.target)
      .map((e) => (e.id === c.target ? { ...e, head: text } : { ...e, lines: c.kind === 'remove' ? e.lines.filter((l) => l.id !== c.target) : e.lines.map((l) => (l.id === c.target ? { ...l, text, at: at.length ? at : l.at } : l)) }))
      .filter((e) => e.lines.length);
  }
  return setEntries(r, part, list);
}

/** 여러 줄 칸에서 고친 글을 줄마다 맞춘다 — 그대로인 줄은 근거를 지키고, 바뀐 줄만 「직접 고침」 */
export function relines(old: ReportLine[], texts: string[]): ReportLine[] {
  const left = [...old];
  const kept = texts.map((t) => {
    const i = left.findIndex((l) => l.text === t);
    return i < 0 ? null : left.splice(i, 1)[0];
  });
  return texts.map((text, i) => {
    if (kept[i]) return kept[i]!;
    const k = left.indexOf(old[i]); // 같은 자리의 줄을 고친 것
    return k < 0 ? { id: newId(), text, at: [], hand: true } : { ...left.splice(k, 1)[0], text, hand: true };
  });
}

/** 직함·소속을 뺀 이름: 「마케팅팀 홍길동 대리」 → 홍길동. 부서만 적은 것은 뺀다 */
export function personOf(s: string): string {
  return s.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).filter((w) => !/(?:팀|본부|센터|사업부)$/.test(w) && !/^(?:외|및|등|전원|임원|참석자)$/.test(w)).map((w) => w.replace(/(?:님|씨)$/, '')).filter((w) => !/^(?:대표|이사|상무|전무|부사장|사장|부장|차장|과장|대리|주임|사원|선임|책임|수석|매니저|팀장|실장|본부장|파트장|대표이사|교수|강사|박사|원장)$/.test(w)).join(' ');
}

const parts = (s: string) => s.split(/\s*[,/·\n]\s*/).map((x) => x.trim()).filter(Boolean);
export const FIXED = 'AI TFT 고정 구성원';
/** 담당 칸의 고정 구성원을 한 이름으로 묶는다 */
export function ownerLabel(owner: string, members: string): string {
  const all = parts(members).flatMap((m) => [m, personOf(m)]).filter((m) => m.length > 1);
  return [...new Set(parts(owner).map((o) => (all.some((m) => o.includes(m)) ? FIXED : o)))].join('/');
}
