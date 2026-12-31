import { useEffect, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { Button, Notice, StatusBadge, TextInput, Textarea } from '@its-mkt/its-ui';
import { type PostFacts, type ReadyType, CATEGORIES, POST_TYPES, missingFacts, quoteFound, unsupported } from '../../../shared/post';
import Select from '../../components/Select';
import FoldPanel from './FoldPanel';

interface Props { type: ReadyType; facts: PostFacts; source: string; disabled?: boolean; /** 미리보기에서 값을 눌러 왔을 때 펼친 채로 */ startOpen?: boolean; onChange: (f: PostFacts) => void }

/** 원본 자료에서 뽑은 값 — 여기 있는 값만 글에 쓴다. 따로 단계를 두지 않고 접어 두며, 정할 것이 있을 때만 저절로 펼친다 (2026-12-31) */
export default function FactsEditor({ type, facts, source, disabled, startOpen, onChange }: Props) {
  const def = POST_TYPES[type];
  const optional = new Set(def.required.filter((r) => r.optional).map((r) => r.key));
  const missing = missingFacts(type, facts);
  const bad = unsupported(facts, source);
  const problem = facts.conflicts.length + bad.length > 0;
  const [open, setOpen] = useState(problem || !!startOpen);
  useEffect(() => {
    if (problem) setOpen(true);
  }, [problem]);
  const set = <K extends 'facts' | 'specs' | 'steps'>(k: K, i: number, v: Partial<PostFacts[K][number]>) => onChange({ ...facts, [k]: facts[k].map((x, n) => (n === i ? { ...x, source: 'user', ...v } : x)) });
  const drop = (k: 'facts' | 'specs' | 'steps', i: number) => onChange({ ...facts, [k]: (facts[k] as unknown[]).filter((_, n) => n !== i) });
  const state = (v: { quote: string | null; source: string }, empty: boolean, ok: () => void) =>
    empty ? <StatusBadge level="neutral" size="sm">비어 있음</StatusBadge>
    : v.source === 'user' ? <StatusBadge level="ok" size="sm">직접 확인</StatusBadge>
    : quoteFound(v.quote, source) ? <StatusBadge level="ok" size="sm">근거 있음</StatusBadge>
    : <Button size="xs" icon={Check} disabled={disabled} onClick={ok} title="원본 자료에서 근거 문장을 찾지 못했습니다. 맞는 값이면 누르세요.">근거 없음 — 맞음</Button>;
  const del = (label: string, f: () => void) => <Button size="sm" iconOnly icon={Trash2} aria-label={`${label} 삭제`} disabled={disabled} onClick={f} />;

  return (
    <FoldPanel title="자료에서 뽑은 값" hint={def.customer ? '여기 있는 값만 글에 씁니다. 틀린 값을 고친 뒤 글을 다시 만드세요' : '글의 기준이 되는 값입니다. 틀린 값을 고친 뒤 글을 다시 만드세요'} closedHint={problem ? '정할 값이 있습니다. 펼쳐서 확인하세요' : '선택 — 값이 틀렸을 때만 펼쳐서 고치세요'} open={open} onOpen={setOpen} disabled={disabled} className="pf-facts">
      {facts.conflicts.map((c, i) => (
        <Notice key={c} tone="error" role="note" title="자료 안에서 값이 서로 다릅니다" action={<Button size="sm" onClick={() => onChange({ ...facts, conflicts: facts.conflicts.filter((_, n) => n !== i) })}>아래 값으로 확정</Button>}>{c}</Notice>
      ))}
      {bad.length > 0 && <Notice tone="warn" role="note" title={`근거를 찾지 못한 값 ${bad.length}개`}>{bad.join(', ')} — 고치거나 「맞음」을 누르세요.</Notice>}
      {missing.length > 0 && <Notice tone="info" role="note" title={`비어 있는 필수 값 ${missing.length}개`}>{missing.join(', ')} — 비워 두면 그 내용은 글에서 빠집니다.</Notice>}

      {def.customer && <div className="pf-row">
        <span className="pf-row__name">제품 분류</span>
        <Select aria-label="제품 분류" value={facts.productCategory} onChange={(v) => onChange({ ...facts, productCategory: v })} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
      </div>}
      {facts.facts.map((f, i) => (
        <div className="pf-row" key={i}>
          {f.key === 'extra' ? <TextInput aria-label="항목 이름" value={f.label} onChange={(e) => set('facts', i, { label: e.target.value })} /> : <span className="pf-row__name">{f.label} {!optional.has(f.key) && <em className="req">*</em>}</span>}
          <div className="pf-row__val">
            <Textarea rows={1} aria-label={f.label} value={f.value ?? ''} onChange={(e) => set('facts', i, { value: e.target.value || null })} />
            {f.quote && <small className="pf-quote">원문: {f.quote}</small>}
          </div>
          {state(f, !f.value?.trim(), () => set('facts', i, {}))}
          {f.key === 'extra' ? del(f.label, () => drop('facts', i)) : <span />}
        </div>
      ))}
      <Button size="sm" icon={Plus} onClick={() => onChange({ ...facts, facts: [...facts.facts, { key: 'extra', label: '', value: null, quote: null, source: 'user' }] })}>항목 추가</Button>

      {def.customer && <>
      <h3 className="pf-h3">사양</h3>
      {facts.specs.map((s, i) => (
        <div className="pf-row pf-row--spec" key={i}>
          <TextInput aria-label="제품" placeholder="제품" value={s.group} onChange={(e) => set('specs', i, { group: e.target.value })} />
          <TextInput aria-label="사양 이름" placeholder="CPU" value={s.label} onChange={(e) => set('specs', i, { label: e.target.value })} />
          <TextInput aria-label="사양 값" value={s.value} onChange={(e) => set('specs', i, { value: e.target.value })} title={s.quote ?? undefined} />
          {state(s, !s.value.trim(), () => set('specs', i, {}))}
          {del(s.label || '사양', () => drop('specs', i))}
        </div>
      ))}
      <Button size="sm" icon={Plus} onClick={() => onChange({ ...facts, specs: [...facts.specs, { group: facts.specs.at(-1)?.group ?? '', label: '', value: '', quote: null, source: 'user' }] })}>사양 추가</Button>

      <h3 className="pf-h3">작업 단계</h3>
      {facts.steps.map((s, i) => (
        <div className="pf-row" key={i}>
          <TextInput aria-label="단계 이름" value={s.title} onChange={(e) => set('steps', i, { title: e.target.value })} />
          <div className="pf-row__val">
            <Textarea rows={2} aria-label="한 일" value={s.detail} onChange={(e) => set('steps', i, { detail: e.target.value })} />
            {s.quote && <small className="pf-quote">원문: {s.quote}</small>}
          </div>
          {state(s, !s.detail.trim(), () => set('steps', i, {}))}
          {del(s.title || '단계', () => drop('steps', i))}
        </div>
      ))}
      <Button size="sm" icon={Plus} onClick={() => onChange({ ...facts, steps: [...facts.steps, { title: '', detail: '', quote: null, source: 'user' }] })}>단계 추가</Button>
      </>}
    </FoldPanel>
  );
}
