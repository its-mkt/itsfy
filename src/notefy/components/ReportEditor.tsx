import { Plus, X } from 'lucide-react';
import { Button, TextInput, Textarea } from '@its-mkt/its-ui';
import { type Report, type ReportEntry, type ReportTask, type Role, ROLES, sectionsOf } from '../../../shared/note';
import Select from '../../components/Select';
import { newId, newTask, relines, setEntries } from '../lib/report';

const PHASES = (['기획', '실행'] as const).map((value) => ({ value, label: value }));

const ROLE_OPTIONS = (Object.keys(ROLES) as Role[]).map((value) => ({ value, label: ROLES[value] }));
/** 소제목과 여러 줄로 된 묶음들. roles 를 주면 묶음의 모양도 고른다 (이너서클) */
export function EntryList({ label, entries, roles, onChange }: { label: string; entries: ReportEntry[]; roles?: boolean; onChange: (e: ReportEntry[]) => void }) {
  const set = (id: string, v: Partial<ReportEntry> | null) => onChange(entries.flatMap((e) => (e.id === id ? (v ? { ...e, ...v } : []) : e)));
  return (
    <>
      {entries.map((e, i) => (
        <div className={`nf-topic nf-entry${roles ? ' nf-entry--role' : ''}`} key={e.id}>
          {roles && <Select aria-label={`${label} ${i + 1} 모양`} value={e.role ?? 'text'} options={ROLE_OPTIONS} onChange={(role) => set(e.id, { role })} />}
          <TextInput aria-label={`${label} ${i + 1} 소제목`} placeholder={e.role === 'row' ? '왼쪽 칸' : '소제목 (없으면 비워 둠)'} disabled={e.role === 'note'} value={e.head} onChange={(v) => set(e.id, { head: v.target.value, hand: true })} />
          <Button size="sm" iconOnly icon={X} aria-label={`${label} ${i + 1} 빼기`} onClick={() => set(e.id, null)} />
          <Textarea aria-label={`${label} ${i + 1} 내용`} rows={1} value={e.lines.map((l) => l.text).join('\n')} onChange={(v) => set(e.id, { lines: relines(e.lines, v.target.value.split('\n')) })} />
        </div>
      ))}
      <Button size="sm" icon={Plus} onClick={() => onChange([...entries, { id: newId(), head: '', lines: [{ id: newId(), text: '', at: [], hand: true }], hand: true, ...(roles && { role: entries[entries.length - 1]?.role ?? 'text' }) }])}>항목 더하기</Button>
    </>
  );
}

/** 보고서 고치기 — 빈 줄은 보기·복사·워드에서 빠진다. 고친 줄에는 「직접 고침」이 남아 검토가 덮어쓰지 않는다 */
export default function ReportEditor({ report, onChange }: { report: Report; onChange: (r: Report) => void }) {
  const setTask = (id: string, v: Partial<ReportTask> | null) => onChange({ ...report, tasks: report.tasks.flatMap((t) => (t.id === id ? (v ? { ...t, ...v, hand: true } : []) : t)) });

  const tasks = (
    <>
      {report.tasks.map((t, i) => (
        <div className="nf-topic nf-task" key={t.id}>
          <Select aria-label={`업무 ${i + 1} 구분`} value={t.phase} options={PHASES} onChange={(phase) => setTask(t.id, { phase })} />
          <TextInput aria-label={`업무 ${i + 1} 담당`} placeholder={report.kind === 'team' ? '담당 부서' : '담당 부서/담당자'} value={t.owner} onChange={(e) => setTask(t.id, { owner: e.target.value })} />
          {report.kind !== 'team' && <TextInput aria-label={`업무 ${i + 1} 기한`} placeholder="기한" value={t.due} onChange={(e) => setTask(t.id, { due: e.target.value })} />}
          <Button size="sm" iconOnly icon={X} aria-label={`업무 ${i + 1} 빼기`} onClick={() => setTask(t.id, null)} />
          <Textarea aria-label={`업무 ${i + 1} 내용`} rows={1} value={t.text} onChange={(e) => setTask(t.id, { text: e.target.value })} />
        </div>
      ))}
      <Button size="sm" icon={Plus} onClick={() => onChange({ ...report, tasks: [...report.tasks, newTask()] })}>업무 더하기</Button>
    </>
  );
  return (
    <>
      <p className="pf-why">내용은 한 줄에 하나씩 적습니다. 담당과 기한을 비워 두면 문서에 [확인 필요]로 나옵니다.</p>
      {sectionsOf(report).map((s) => (
        <div className="nf-group" role="group" aria-label={s.label} key={s.part}>
          <h3 className="pf-h3">{s.label}</h3>
          {s.tasks ? tasks : <EntryList label={s.label} entries={s.entries} onChange={(e) => onChange(setEntries(report, s.part, e))} />}
        </div>
      ))}
    </>
  );
}
