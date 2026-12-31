import { Plus, X } from 'lucide-react';
import { Button, Field, TextInput, Textarea } from '@its-mkt/its-ui';
import type { NoteDoc } from '../../../shared/note';

const Lines = ({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) => (
  <Field label={label} hint="한 줄에 하나씩 적습니다."><Textarea rows={2} value={value.join('\n')} onChange={(e) => onChange(e.target.value.split('\n'))} /></Field>
);

/** 문서 고치기 — 빈 줄은 보기·복사·워드 파일에서 빠진다 (docOut blocks) */
export default function DocEditor({ doc, onChange }: { doc: NoteDoc; onChange: (d: NoteDoc) => void }) {
  const set = (v: Partial<NoteDoc>) => onChange({ ...doc, ...v });
  const put = <T,>(list: T[], i: number, v: Partial<T>) => list.map((x, k) => (k === i ? { ...x, ...v } : x));
  const cut = <T,>(list: T[], i: number) => list.filter((_, k) => k !== i);
  return (
    <>
      <Field label="제목"><TextInput value={doc.title} onChange={(e) => set({ title: e.target.value })} /></Field>
      <Field label="요약"><Textarea rows={2} value={doc.overview} onChange={(e) => set({ overview: e.target.value })} /></Field>
      <Lines label="결정한 것" value={doc.decisions} onChange={(decisions) => set({ decisions })} />
      <div className="nf-group" role="group" aria-label="할 일">
        <h3 className="pf-h3">할 일</h3>
        {doc.todos.map((t, i) => (
          <div className="nf-todo" key={i}>
            <TextInput aria-label={`할 일 ${i + 1}`} value={t.task} onChange={(e) => set({ todos: put(doc.todos, i, { task: e.target.value }) })} />
            <TextInput aria-label={`담당 ${i + 1}`} placeholder="담당" value={t.owner} onChange={(e) => set({ todos: put(doc.todos, i, { owner: e.target.value }) })} />
            <TextInput aria-label={`기한 ${i + 1}`} placeholder="기한" value={t.due} onChange={(e) => set({ todos: put(doc.todos, i, { due: e.target.value }) })} />
            <Button size="sm" iconOnly icon={X} aria-label={`할 일 ${i + 1} 빼기`} onClick={() => set({ todos: cut(doc.todos, i) })} />
          </div>
        ))}
        <Button size="sm" icon={Plus} onClick={() => set({ todos: [...doc.todos, { task: '', owner: '', due: '' }] })}>할 일 더하기</Button>
      </div>
      <div className="nf-group" role="group" aria-label="내용">
        <h3 className="pf-h3">내용</h3>
        {doc.topics.map((t, i) => (
          <div className="nf-topic" key={i}>
            <TextInput aria-label={`주제 ${i + 1}`} value={t.heading} onChange={(e) => set({ topics: put(doc.topics, i, { heading: e.target.value }) })} />
            <Textarea aria-label={`주제 ${i + 1} 내용`} rows={2} value={t.points.join('\n')} onChange={(e) => set({ topics: put(doc.topics, i, { points: e.target.value.split('\n') }) })} />
          </div>
        ))}
        <Button size="sm" icon={Plus} onClick={() => set({ topics: [...doc.topics, { heading: '', points: [''] }] })}>주제 더하기</Button>
      </div>
      <Lines label="확인할 것" value={doc.open} onChange={(open) => set({ open })} />
    </>
  );
}
