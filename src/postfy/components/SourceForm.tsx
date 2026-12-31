import { useMemo, useRef, useState } from 'react';
import { FileText, WandSparkles } from 'lucide-react';
import { Button, Field, Notice, TextInput, Textarea } from '@its-mkt/its-ui';
import { type Brand, type GroupId, type Post, type ReadyType, BRANDS, ESTIMATE_URL, GROUPS, NOTE_MAX, CHANNEL_NAME, POST_TYPES, SOURCE_MAX, channelsOf } from '../../../shared/post';
import { addressPieces, httpsOk, nameIn } from '../../../shared/postCheck';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import { CheckField, Seg } from '../../components/ui';
import { coreName, maskName, redact } from '../lib/redact';
import { newPost } from '../lib/post';
import ImageFields, { type BadSlot, type ImageValue } from './ImageFields';

/** ① 새 글 — 이름·연락처는 이 화면 안에서 가리고, 가린 글만 넘긴다 */
export default function SourceForm({ disabled, onStart }: { disabled?: string; onStart: (p: Post, names: string[], note: string) => Promise<void> }) {
  const [type, setType] = useState<ReadyType>('case');
  const def = POST_TYPES[type];
  const group = GROUPS.find((g) => (g.types as readonly ReadyType[]).includes(type))!;
  const [brand, setBrand] = useState<Brand>('itket');
  const [sns, setSns] = useState(false);
  const [consent, setConsent] = useState(false);
  const [customer, setCustomer] = useState('');
  const [others, setOthers] = useState('');
  const [anon, setAnon] = useState(false);
  /** 고객사 글이 아닐 때 — 가릴 이름이 정말 없는지 사람이 확인했는지 */
  const [clear, setClear] = useState(false);
  /** 고객사가 없는 글 — 유형이 그렇거나 사람이 골랐거나 */
  const noCustomer = anon || !def.customer;
  const [reveal, setReveal] = useState(false);
  const [raw, setRaw] = useState('');
  /** 글에 바라는 점 — 저장하지 않고 첫 글을 쓸 때만 보낸다 */
  const [note, setNote] = useState('');
  const [keep, setKeep] = useState<ReadonlySet<number>>(new Set());
  const [fileError, setFileError] = useState('');
  const pick = useRef<HTMLInputElement>(null);

  const names = useMemo(() => [anon && def.customer ? '' : customer, ...others.split(/[,\n]/)].map((s) => s.trim()).filter((s) => coreName(s)), [customer, others, anon, def]);
  const r = useMemo(() => redact(raw, names, keep), [raw, names, keep]);
  /** 이름이 바뀌면 자리도 달라진다 */
  const pickType = (t: ReadyType) => (setType(t), setBadPaths({}));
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

  const [all, setMedia] = useState<ImageValue>({ images: [], links: { product: '', estimate: ESTIMATE_URL } });
  /** 이 유형에서 쓰는 것만 (다른 탭에서 넣어 둔 사진·링크는 보내지 않는다) */
  const media = useMemo<ImageValue>(() => ({ images: all.images.filter((i) => def.images.includes(i.role)), links: { product: def.link ? all.links.product : '', estimate: all.links.estimate, ...(!def.customer && all.links.more?.length ? { more: all.links.more } : {}) } }), [all, def]);
  /** 바꾸지 못한 글자가 남은 칸 */
  const [badPaths, setBadPaths] = useState<Partial<Record<BadSlot, boolean>>>({});
  const shown = reveal && !noCustomer;
  const sent = shown ? names.slice(1) : names;
  /** 폴더·파일 이름에 고객사 이름이 있으면 공개 주소로 드러난다 */
  const leak = addressPieces(media).some((x) => nameIn(x.text, sent));
  /** 바라는 점은 가리지 않고 보내므로 이름이 있으면 막는다 */
  const noteLeak = !!nameIn(note, sent);
  const badMedia = Object.entries(badPaths).some(([k, v]) => v && (k === 'more' ? !def.customer : def.images.includes(k as never))) || [media.links.product, media.links.estimate].some((u) => u && !httpsOk(u));

  const blocked = () => {
    if (disabled) return disabled;
    if (!noCustomer && !coreName(customer)) return '고객사 이름을 넣거나 「고객사 이름 없음」을 고르세요.';
    if (!def.customer && !names.length && !clear) return '가릴 이름을 넣거나 「가릴 이름 없음」을 고르세요.';
    if (raw.trim().length < 30) return '원본 자료를 30자 이상 넣으세요.';
    if (r.text.length > SOURCE_MAX) return `원본 자료가 너무 깁니다. ${SOURCE_MAX.toLocaleString()}자 이내로 줄이세요.`;
    if (type === 'monthly' && !consent) return '직원에게 공개 동의를 받았는지 확인하세요.';
    if (noteLeak) return '「글에 바라는 점」에 고객사 이름이 있습니다.';
    if (leak) return '사진 경로나 링크에 고객사 이름이 있습니다.';
    if (badMedia) return '사진 경로와 링크를 확인하세요.';
    return '';
  };
  const why = blocked();
  const [saving, setSaving] = useState(false);
  const [startError, setStartError] = useState('');
  const start = async () => {
    setSaving(true);
    setStartError('');
    try {
      await onStart(newPost({ type, sourceText: r.text, maskedCustomer: noCustomer ? null : reveal ? customer.trim() : maskName(customer), noCustomer, revealCustomer: shown, ...(type === 'promo' ? { brand } : {}), ...(type === 'monthly' ? { consent } : {}), channels: channelsOf(type, type === 'promo' ? brand : undefined, def.sns === 'always' || sns), ...media }), sent, note.trim());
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
      <h2 className="panel__title">새 글 <small>자료를 붙여넣으면 채널별 글을 만듭니다</small></h2>
      <Seg<GroupId> className="pf-group" aria-label="글 종류" value={group.id} onChange={(id) => pickType(GROUPS.find((g) => g.id === id)!.types[0])} items={GROUPS.map((g) => ({ value: g.id, label: g.name }))} />
      <div className="pf-kind">
        {group.types.length > 1 && <Seg<ReadyType> aria-label="세부 종류" value={type} onChange={pickType} items={group.types.map((v) => ({ value: v, label: POST_TYPES[v].name }))} />}
        {type === 'promo' && <Seg<Brand> aria-label="프로모션 브랜드" value={brand} onChange={setBrand} items={(Object.keys(BRANDS) as Brand[]).map((v) => ({ value: v, label: BRANDS[v] }))} />}
        <p className="pf-why">{def.hint}. 올릴 곳: {channelsOf(type, type === 'promo' ? brand : undefined, def.sns === 'always' || sns).map((c) => CHANNEL_NAME[c]).join(', ')}</p>
      </div>
      <div className="pf-cols">
        {def.customer && <Field label="고객사 이름" required={!noCustomer} hint={noCustomer ? '글에는 「고객사」로 나옵니다.' : customer.trim() ? `글에는 「${reveal ? customer.trim() : maskName(customer)}」(으)로 나옵니다.${reveal ? '' : ' 실명은 저장하거나 보내지 않습니다.'}` : '실명은 이 화면에서 가리는 데만 씁니다.'}>
          <TextInput value={customer} disabled={noCustomer} autoComplete="off" onChange={(e) => reset(setCustomer)(e.target.value)} placeholder="예: 주식회사 가나다" />
        </Field>}
        <Field label={def.customer ? '함께 가릴 이름' : '가릴 이름'} hint={def.customer ? '영문 이름·약칭·최종 고객·담당자 이름. 여러 개는 쉼표로 나눕니다.' : `고객사·담당자처럼 글에 나오면 안 되는 이름. 글에는 「고객사」로 나옵니다.${customer.trim() ? ' 구축사례 탭에 넣은 고객사 이름도 함께 가립니다.' : ''}`}>
          <TextInput value={others} autoComplete="off" onChange={(e) => reset(setOthers)(e.target.value)} placeholder="예: GND, 가나다연구소" />
        </Field>
      </div>
      {!def.customer && !names.length && <CheckField checked={clear} onChange={setClear}>가릴 이름 없음 (자료에 고객사 이름이 나오지 않습니다)</CheckField>}
      {def.sns === 'ask' && <CheckField checked={sns} onChange={setSns}>인스타그램·페이스북에도 올리기 (요청이 있을 때만)</CheckField>}
      {type === 'monthly' && <CheckField checked={consent} onChange={setConsent}>글에 나오는 직원에게 공개 동의를 받았습니다. 이름은 가리지 않고 Claude 로 보내며, 글과 함께 서버에 저장합니다</CheckField>}
      {def.customer && <div className="actions">
        <CheckField checked={noCustomer} onChange={reset(setAnon)}>고객사 이름 없음</CheckField>
        <CheckField checked={shown} disabled={noCustomer} onChange={setReveal}>실명 공개 (고객이 동의한 경우만)</CheckField>
      </div>}
      {shown && <Notice tone="warn" role="note">글에 고객사 실명이 그대로 나오고, 승인된 사용자 모두가 볼 수 있게 서버에 저장됩니다. 고객이 공개에 동의했는지 확인하세요.</Notice>}
      <Field label="원본 자료" required hint={`${raw.length.toLocaleString()}자 — ${def.customer ? '설치 보고, 견적 내역, 메신저 내용을' : '기획안, 메신저 내용을'} 정리하지 않고 그대로 넣어도 됩니다.`}>
        <Textarea rows={12} value={raw} onChange={(e) => reset(setRaw)(e.target.value)} placeholder={def.source} />
      </Field>
      {fileError && <p className="msg msg--error" role="alert">{fileError}</p>}
      {raw.trim() && (names.length > 0 || r.contacts.length > 0) && (
        <div className="pf-redact">
          <Notice tone={noCustomer || r.hits.length ? 'info' : 'warn'} role="note" title={`이름 ${r.hits.length - keep.size}곳을 가리고 연락처 ${r.contacts.length}건을 지웁니다`}>
            {r.hits.length ? '잘못 가린 곳은 눌러서 되돌리세요. ' : names.length ? '원본 자료에서 이름을 찾지 못했습니다. 다르게 적힌 이름이 있으면 「함께 가릴 이름」에 넣으세요. ' : ''}
            사람 이름은 자동으로 다 찾지 못합니다. 남은 이름이 없는지 한 번 읽어 보세요.
          </Notice>
          <div className="pf-marked" tabIndex={0} role="region" aria-label="가릴 곳 확인">{marked}</div>
        </div>
      )}
      <Field label="글에 바라는 점 (선택)" hint="예: 설치 과정을 자세히, 문장을 짧게" error={noteLeak ? '고객사 이름이 있습니다. 「고객사」로 바꿔 쓰세요.' : undefined}>
        <TextInput value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {(def.images.length > 0 || def.link || !def.customer) && <div className="pf-media">
        <div className="pf-media__head">
          <h3 className="pf-h3">{def.images.length ? '사진·링크' : '링크'} <small>선택 — 나중에 「점검·복사」에서 넣어도 됩니다</small></h3>
          {def.images.length > 0 && <p className="pf-why">이미지 서버의 {def.itket === 'digest' ? '자료실' : '구축사례'} 폴더에 사진을 올린 뒤, 알드라이브 경로를 그대로 붙여넣으세요.</p>}
        </div>
        <ImageFields key={type} def={def} value={media} product={null} autoLink onChange={(v) => setMedia((m) => ({ ...m, ...v }))} onBad={(role, bad) => setBadPaths((x) => ({ ...x, [role]: bad }))} />
        {leak && <Notice tone="error" role="alert" title="경로에 고객사 이름이 있습니다">이미지 주소는 누구나 볼 수 있습니다. 폴더와 파일 이름을 「20261217-hp-z4-g5」처럼 날짜와 제품으로 바꾼 뒤 다시 넣으세요.</Notice>}
      </div>}
      {startError && <ErrorHelpBox error={startError} retry="「글 만들기」를 다시 누르세요." />}
      <div className="actions pf-end">
        <input ref={pick} type="file" accept=".txt,.md,.csv" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void open(f); }} />
        {why && <span className="pf-why">{why}</span>}
        <Button icon={FileText} onClick={() => pick.current?.click()}>텍스트 파일 열기</Button>
        <Button variant="primary" icon={WandSparkles} disabled={!!why || saving} onClick={start}>글 만들기</Button>
      </div>
    </section>
  );
}
