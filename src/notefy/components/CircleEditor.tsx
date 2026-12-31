import { Plus, X } from 'lucide-react';
import { Button, Field, TextInput } from '@its-mkt/its-ui';
import type { Circle, CircleTopic } from '../../../shared/note';
import { newId } from '../lib/report';
import { EntryList } from './ReportEditor';

/** 이너서클 회의록 고치기 — 주제마다 묶음의 모양(설명·카드·표·시사점)을 고른다. 빈 묶음은 문서에서 빠진다 */
export default function CircleEditor({ circle, onChange }: { circle: Circle; onChange: (c: Circle) => void }) {
  const set = (id: string, v: Partial<CircleTopic> | null) => onChange({ ...circle, topics: circle.topics.flatMap((t) => (t.id === id ? (v ? { ...t, ...v } : []) : t)) });
  return (
    <>
      <div className="pf-cols">
        <Field label="제목" hint="파일 이름에도 씁니다."><TextInput value={circle.title} onChange={(e) => onChange({ ...circle, title: e.target.value })} /></Field>
        <Field label="다룬 내용"><TextInput value={circle.sub} onChange={(e) => onChange({ ...circle, sub: e.target.value })} /></Field>
      </div>
      {circle.topics.map((t, i) => {
        const label = `주제 ${i + 1}`;
        return (
          <div className="nf-group" role="group" aria-label={label} key={t.id}>
            <h3 className="pf-h3">{label}</h3>
            <div className="nf-head nf-head--field">
              <TextInput aria-label={`${label} 제목`} placeholder="주제 제목" value={t.head} onChange={(e) => set(t.id, { head: e.target.value, hand: true })} />
              <Button size="sm" icon={X} onClick={() => set(t.id, null)}>주제 빼기</Button>
            </div>
            {t.entries.some((e) => e.role === 'row') && (
              <div className="pf-cols">
                {['왼쪽', '오른쪽'].map((side, k) => <TextInput key={side} aria-label={`${label} 표 ${side} 칸 제목`} placeholder={`표 ${side} 칸 제목`} value={t.cols[k] ?? ''} onChange={(e) => set(t.id, { cols: [0, 1].map((n) => (n === k ? e.target.value : t.cols[n] ?? '')) })} />)}
              </div>
            )}
            <EntryList label={label} entries={t.entries} roles onChange={(entries) => set(t.id, { entries })} />
          </div>
        );
      })}
      <Button className="nf-add" size="sm" icon={Plus} onClick={() => onChange({ ...circle, topics: [...circle.topics, { id: newId(), head: '', cols: [], entries: [], hand: true }] })}>주제 더하기</Button>
      <div className="nf-group" role="group" aria-label="결론 및 향후 다짐">
        <h3 className="pf-h3">결론 및 향후 다짐</h3>
        <EntryList label="결론" entries={circle.closing} onChange={(closing) => onChange({ ...circle, closing })} />
      </div>
    </>
  );
}
