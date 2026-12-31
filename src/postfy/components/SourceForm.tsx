import { useMemo, useRef, useState } from 'react';
import { FileText, WandSparkles } from 'lucide-react';
import { Button, Field, Notice, TextInput, Textarea } from '@its-mkt/its-ui';
import { type Post, type ReadyType, POST_TYPES, SOURCE_MAX } from '../../../shared/post';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import { CheckField, Seg } from '../../components/ui';
import { coreName, maskName, redact } from '../lib/redact';
import { newPost } from '../lib/post';

/** ① 새 글 — 이름·연락처는 이 화면 안에서 가리고, 가린 글만 넘긴다 */
export default function SourceForm({ disabled, onStart }: { disabled?: string; onStart: (p: Post, names: string[]) => Promise<void> }) {
  const [type, setType] = useState<ReadyType>('case');
  const [customer, setCustomer] = useState('');
  const [others, setOthers] = useState('');
  const [noCustomer, setNoCustomer] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [raw, setRaw] = useState('');
  const [keep, setKeep] = useState<ReadonlySet<number>>(new Set());
  const [fileError, setFileError] = useState('');
  const pick = useRef<HTMLInputElement>(null);

  const names = useMemo(() => [noCustomer ? '' : customer, ...others.split(/[,\n]/)].map((s) => s.trim()).filter((s) => coreName(s)), [customer, others, noCustomer]);
  const r = useMemo(() => redact(raw, names, keep), [raw, names, keep]);
  /** 이름이 바뀌면 자리도 달라진다 */
  const reset = <T,>(set: (v: T) => void) => (v: T) => (set(v), setKeep(new Set()));

  const open = async (f: File) => {
    setFileError('');
    if (!/\.(txt|md|csv)$/i.test(f.name)) return setFileError('글자 파일(.txt)만 열 수 있습니다. 한글·워드 문서는 내용을 복사해 붙여넣으세요.');
    const buf = await f.arrayBuffer();
    let t: string;
    try {
      t = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      t = new TextDecoder('euc-kr').decode(buf); // 메모장 옛 저장 방식
    }
    reset(setRaw)(t);
  };

  const why = disabled || (!noCustomer && !coreName(customer) ? '고객사 이름을 넣거나 「고객사 이름 없음」을 고르세요.' : raw.trim().length < 30 ? '원자료를 30자 이상 넣으세요.' : r.text.length > SOURCE_MAX ? `원자료가 너무 깁니다. ${SOURCE_MAX.toLocaleString()}자 이내로 줄이세요.` : '');
  const [saving, setSaving] = useState(false);
  const [startError, setStartError] = useState('');
  const start = async () => {
    setSaving(true);
    setStartError('');
    try {
      await onStart(newPost({ type, sourceText: r.text, maskedCustomer: noCustomer ? null : reveal ? customer.trim() : maskName(customer), noCustomer, revealCustomer: reveal && !noCustomer }), reveal ? names.slice(1) : names);
    } catch (e) {
      setStartError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  // 가린 자리를 강조해 보여 준다 — 누르면 되돌리거나 다시 가린다
  const marked = useMemo(() => {
    const out: React.ReactNode[] = [];
    let at = 0;
    const gone = new Set(r.contacts);
    for (const h of [...r.hits, ...r.contacts].sort((a, b) => a.start - b.start)) {
      const off = keep.has(h.start);
      out.push(raw.slice(at, h.start));
      at = h.end;
      if (gone.has(h)) {
        out.push(<span key={h.start} className="pf-gone">[삭제됨]</span>);
        continue;
      }
      out.push(
        <button key={h.start} type="button" className={`pf-hit${off ? ' is-off' : ''}`} aria-pressed={!off} title={off ? '누르면 다시 가립니다' : '고객사 이름이 아니면 눌러서 되돌리세요'} onClick={() => setKeep((k) => { const n = new Set(k); if (!n.delete(h.start)) n.add(h.start); return n; })}>
          {h.text}
        </button>,
      );
    }
    out.push(raw.slice(at));
    return out;
  }, [raw, r, keep]);

  return (
    <section className="panel pf-form">
      <h2 className="panel__title">새 글 <small>자료를 붙여넣으면 사실을 뽑고, 확인한 사실로 채널별 글을 만듭니다</small></h2>
      <Seg aria-label="글 유형" value={type} onChange={setType} items={(Object.keys(POST_TYPES) as ReadyType[]).map((v) => ({ value: v, label: POST_TYPES[v].name }))} />
      <div className="pf-cols">
        <Field label="고객사 이름" required={!noCustomer} hint={noCustomer ? '글에는 「고객사」로 나옵니다.' : customer.trim() ? `글에는 「${reveal ? customer.trim() : maskName(customer)}」(으)로 나옵니다.${reveal ? '' : ' 실명은 저장하거나 보내지 않습니다.'}` : '실명은 이 화면에서 가리는 데만 씁니다.'}>
          <TextInput value={customer} disabled={noCustomer} autoComplete="off" onChange={(e) => reset(setCustomer)(e.target.value)} placeholder="예: 주식회사 가나다" />
        </Field>
        <Field label="함께 가릴 이름" hint="영문 이름·약칭·최종 고객·담당자 이름. 여러 개는 쉼표로 나눕니다.">
          <TextInput value={others} autoComplete="off" onChange={(e) => reset(setOthers)(e.target.value)} placeholder="예: GND, 가나다연구소" />
        </Field>
      </div>
      <div className="actions">
        <CheckField checked={noCustomer} onChange={reset(setNoCustomer)}>고객사 이름 없음</CheckField>
        <CheckField checked={reveal && !noCustomer} disabled={noCustomer} onChange={setReveal}>실명 공개 (고객이 동의한 경우만)</CheckField>
      </div>
      {reveal && !noCustomer && <Notice tone="warn" role="note">글에 고객사 실명이 그대로 나오고, 승인된 사용자 모두가 볼 수 있게 서버에 저장됩니다. 고객이 공개에 동의했는지 확인하세요.</Notice>}
      <Field label="원자료" required hint={`${raw.length.toLocaleString()}자 — 설치 보고, 견적 내역, 메신저 내용을 정리하지 않고 그대로 넣어도 됩니다.`}>
        <Textarea rows={12} value={raw} onChange={(e) => reset(setRaw)(e.target.value)} placeholder={'설치일, 장비 이름과 수량, 사양, 한 작업, 구축 목적 등을 붙여넣으세요.'} />
      </Field>
      {fileError && <p className="msg msg--error" role="alert">{fileError}</p>}
      {raw.trim() && (names.length > 0 || r.contacts.length > 0) && (
        <div className="pf-redact">
          <Notice tone={noCustomer || r.hits.length ? 'info' : 'warn'} role="note" title={`이름 ${r.hits.length - keep.size}곳을 가리고 연락처 ${r.contacts.length}건을 지웁니다`}>
            {r.hits.length ? '잘못 가린 곳은 눌러서 되돌리세요. ' : names.length ? '원자료에서 이름을 찾지 못했습니다. 다르게 적힌 이름이 있으면 「함께 가릴 이름」에 넣으세요. ' : ''}
            사람 이름은 자동으로 다 찾지 못합니다. 남은 이름이 없는지 한 번 읽어 보세요.
          </Notice>
          <div className="pf-marked" tabIndex={0} role="region" aria-label="가릴 곳 확인">{marked}</div>
        </div>
      )}
      {startError && <ErrorHelpBox error={startError} retry="「사실 뽑기」를 다시 누르세요." />}
      <div className="actions pf-end">
        <input ref={pick} type="file" accept=".txt,.md,.csv" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void open(f); }} />
        {why && <span className="pf-why">{why}</span>}
        <Button icon={FileText} onClick={() => pick.current?.click()}>텍스트 파일 열기</Button>
        <Button variant="primary" icon={WandSparkles} disabled={!!why || saving} onClick={start}>사실 뽑기</Button>
      </div>
    </section>
  );
}
