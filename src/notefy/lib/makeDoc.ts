// 받아쓴 글 → 문서·보고서, 보고서 검토. 이름·연락처는 가려서 보내고 받은 글에서 되돌린다
import { type NoteDoc, type Paper, type ReportChange, isReportKind } from '../../../shared/note';
import { collect } from '../../lib/api';
import { maskDeep, namesOf, unmask } from './mask';
import type { Note } from './noteDb';
import { type ReviewItem, newId, personOf, textNow } from './report';

/** 가릴 이름 — 적어 둔 이름에 AI TFT 구성원·참석자를 더한다 (직함·부서는 뺀다) */
export const hiddenNames = (n: Pick<Note, 'names' | 'members' | 'people' | 'circle'>) =>
  namesOf([n.names, ...[n.members, n.people, ...Object.values(n.circle)].join(',').split(/[,\n/·]/).map(personOf).filter((p) => p.replace(/\s/g, '').length > 1)].join(','));

type Status = (m: string) => void;
export async function makeDoc(n: Note, status: Status, signal: AbortSignal): Promise<Pick<Note, 'doc' | 'report' | 'review'> & { costUsd: number }> {
  const { value: { transcript, hint }, hidden } = maskDeep({ transcript: n.transcript, hint: n.hint }, hiddenNames(n));
  const r = await collect('note/doc', { kind: n.kind, transcript, ...(hint.trim() && { hint }) }, { status }, signal);
  const got = unmask(JSON.parse(r.text) as NoteDoc | Paper, hidden);
  const report = isReportKind(n.kind) ? (got as Paper) : null;
  return { doc: report ? null : (got as NoteDoc), report, review: null, costUsd: r.usage?.costUsd ?? 0 };
}

export async function reviewReport(n: Note, status: Status, signal: AbortSignal): Promise<{ review: ReviewItem[]; costUsd: number }> {
  const sent = n.report!;
  const { value, hidden } = maskDeep({ transcript: n.transcript, report: sent }, hiddenNames(n));
  const r = await collect('note/review', { kind: sent.kind, ...value }, { status }, signal);
  const { changes } = unmask(JSON.parse(r.text) as { changes: ReportChange[] }, hidden);
  const round = newId(); // 두 번째 검토의 줄 id 가 첫 번째와 겹치지 않게
  return { review: changes.map((c) => ({ ...c, id: `${round}-${c.id}`, was: textNow(sent, c) ?? '' })), costUsd: r.usage?.costUsd ?? 0 };
}
