import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Undo2, WandSparkles, X } from 'lucide-react';
import { Button, Field, Notice, Spinner, TextInput } from '@its-mkt/its-ui';
import { type ChannelId, type Post, type Section, NOTE_MAX, POST_TYPES, channelsOf, factsForWriting, hashOf, mainHashOf, unsupported, wantsSns } from '../../../shared/post';
import { PREV, checkPost, contentHash, hidesName, isApproved, nameIn } from '../../../shared/postCheck';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import Stepper from '../../components/Stepper';
import { CheckField, Fold } from '../../components/ui';
import { costOf, extractFacts, reviseSection, writeMain, writeSocial } from '../lib/postApi';
import { now, swapPrev, withFacts, withMain, withSocial } from '../lib/post';
import { writeAt } from '../lib/inline';
import { useEditHistory } from '../../lib/useEditHistory';
import FactsEditor from './FactsEditor';
import ContentEditor from './ContentEditor';
import ImagesEditor from './ImagesEditor';
import CheckPanel from './CheckPanel';
import NameForm from './NameForm';
import ChannelTabs from './ChannelTabs';

const STEPS = ['원본 자료', '점검·복사'] as const;
interface Props {
  post: Post;
  names: string[];
  onNames: (n: string[]) => void;
  /** 늘 최신 글에 덧쓴다 (만드는 동안 고친 것을 잃지 않게) */
  update: (f: (p: Post) => Post) => void;
  onApprove: (p: Post) => Promise<void>;
  onBusy: (b: boolean) => void;
  onUploading: (b: boolean) => void;
  /** 방금 만든 글의 id 와 새 글 화면에서 적은 「글에 바라는 점」 */
  fresh: { current: { id: string; note: string } };
  /** 저장 상태 글자 */
  saved: string;
  /** 새로 만들 수 없는 이유 (월 한도 등) */
  blocked: string;
}

export default function PostPage({ post, names, onNames, update, onApprove, onBusy, onUploading, fresh, saved, blocked }: Props) {
  const step = post.main ? 2 : 1;
  const [shown, setShown] = useState(step);
  /** 미리보기에서 뽑은 값을 눌러 왔는지 — 그 칸을 펼치고 거기로 내린다 */
  const [toFacts, setToFacts] = useState(false);
  const factsBox = useRef<HTMLDivElement>(null);
  const pick = (n: number, fact = false) => (setToFacts(fact), setShown(n));
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState(() => (fresh.current.id === post.id ? fresh.current.note : ''));
  const abort = useRef<AbortController | null>(null);
  const findings = useMemo(() => checkPost(post, { names }), [post, names]);
  const errors = findings.filter((f) => f.level === 'error').length;

  const run = async (label: string, work: (status: (m: string) => void, signal: AbortSignal) => Promise<void>) => {
    if (abort.current) return;
    const ac = (abort.current = new AbortController());
    setError('');
    setBusy(label);
    onBusy(true);
    try {
      await work((m) => setBusy(`${label} — ${m}`), ac.signal);
    } catch (e) {
      const cost = costOf(e);
      if (cost) update((p) => ({ ...p, costUsd: p.costUsd + cost }));
      setError(ac.signal.aborted ? '취소했습니다.' : e instanceof Error ? e.message : String(e));
    } finally {
      abort.current = null;
      setBusy('');
      onBusy(false);
    }
  };

  const facts = () =>
    run('자료를 읽는 중', async (s, sig) => {
      const r = await extractFacts({ type: post.type, sourceText: post.sourceText, brand: post.brand }, s, sig);
      const next = withFacts(post, r.value);
      update((p) => ({ ...withFacts(p, r.value), costUsd: p.costUsd + r.costUsd }));
      // 처음 만드는 글은 정할 값이 없으면 멈추지 않고 글까지 쓴다. 이미 쓴 글은 사람이 눌러야 다시 만든다
      if (!post.main && !stopOf(next)) await write(next, null, sig);
    });
  const def = POST_TYPES[post.type];
  // 되돌리기 — 사람이 고친 것만. 글을 만들거나 직전 글과 바꾸면 거기서 새로 시작한다 (되돌리다 남겨 둔 직전 글을 잃지 않게)
  const written = useMemo(() => JSON.stringify([post.main, post.social]), [post.main, post.social]);
  const prevKey = useMemo(() => hashOf(post.prevContent), [post.prevContent]);
  const history = useEditHistory(written, (v) => { const [main, social] = JSON.parse(v); update((p) => ({ ...p, main, social })); }, `${post.id}|${!!busy}|${prevKey}`);
  /** 고객사 글이 아니면 가린 원본 자료도 함께 보낸다 */
  const extra = (p: Post) => ({ brand: p.brand, ...(def.customer ? {} : { sourceText: p.sourceText }) });
  const social = async (p: Post, s: (m: string) => void, sig: AbortSignal) => {
    const r = await writeSocial({ part: 'social', type: p.type, facts: p.facts!, main: p.main!, brand: p.brand, sns: wantsSns(p) }, s, sig);
    update((x) => ({ ...withSocial(x, r.value), costUsd: x.costUsd + r.costUsd }));
  };
  /** 본문 → SNS·카드까지 이어서. confirmed = 사람이 값을 보고 누른 시각 (자료에서 바로 이어 쓰면 null) */
  const write = async (p: Post, confirmed: string | null, sig: AbortSignal) => {
    setBusy('본문을 쓰는 중');
    const r = await writeMain({ part: 'main', type: p.type, facts: p.facts!, note: note.trim() || undefined, ...extra(p) }, (m) => setBusy(`본문을 쓰는 중 — ${m}`), sig);
    update((x) => ({ ...withMain({ ...x, factsConfirmedAt: confirmed }, r.value), costUsd: x.costUsd + r.costUsd }));
    setNote('');
    setBusy('SNS·카드 문구를 쓰는 중');
    pick(2);
    await social(withMain(p, r.value), (m) => setBusy(`SNS·카드 문구를 쓰는 중 — ${m}`), sig);
  };
  const generate = () => run('본문을 쓰는 중', (_, sig) => write(post, now(), sig));
  const revise = (sec: Section, n: string) =>
    run(`「${sec.heading}」을 다시 쓰는 중`, async (s, sig) => {
      const r = await reviseSection({ type: post.type, facts: post.facts!, section: sec, note: n, ...extra(post) }, s, sig);
      update((p) => (p.main ? { ...p, main: { ...p.main, sections: p.main.sections.map((x) => (x.id === sec.id ? r.value : x)) }, costUsd: p.costUsd + r.costUsd } : p));
    });

  // 새 글은 열자마자 자료를 읽고 글을 쓴다 (다시 열었을 때는 단추로)
  useEffect(() => {
    if (fresh.current.id !== post.id || post.facts) return;
    fresh.current = { id: '', note: '' };
    void facts();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 단계를 옮기면 맨 위부터 보인다 (뽑은 값을 눌러 왔으면 그 칸부터)
  useEffect(() => {
    if (toFacts && factsBox.current) return void factsBox.current.scrollIntoView();
    window.scrollTo(0, 0); // 값을 돌려주지 않는다 — 요즘 크롬은 Promise 를 돌려줘 React 가 정리 함수로 부르다 멈춘다
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const stale = !!post.main && !!post.facts && post.factsHash !== hashOf(factsForWriting(post.facts));
  // Claude 에게 보내기 전에 실명이 섞였는지 본다. 이름을 모르면(글을 새로 열었을 때) 먼저 받는다
  const needName = !names.length && hidesName(post);
  const guardOf = (list: typeof findings, n = '') => {
    const leak = list.find((f) => f.code === 'C01' && f.where !== PREV);
    return blocked ? blocked
    : needName ? '위에 가린 이름을 먼저 넣으세요. 실명이 섞여 나가지 않는지 확인합니다.'
    : leak ? `${leak.where}에 고객사 실명이 있습니다. 가린 이름으로 바꾸세요.`
    : nameIn(n, names) ? '요청에 고객사 실명이 있습니다. 「고객사」로 바꿔 쓰세요.' : '';
  };
  /** 올리기로 한 곳의 문구가 빠져 있는지 (SNS 를 나중에 켰을 때 등) */
  const lacking = !post.social || (wantsSns(post) && !post.social.instagram.trim()) || (def.itket === 'digest' && !post.social.digest.length);
  const setSns = (on: boolean) => update((p) => {
    const next = { ...p, channels: channelsOf(p.type, p.brand, on) };
    // 올릴 문구가 아직 없으면 승인한 글이 아니다
    return on && isApproved(p.status) && !p.social?.instagram.trim() ? { ...next, status: 'generated' as const } : next;
  });
  const guard = (n = '') => guardOf(findings, n);
  /** 글을 쓰기 전에 사람이 정해야 하는 것 */
  const stopOf = (p: Post, list = checkPost(p, { names })) => !p.facts ? '' : guardOf(list, note) || (p.facts.conflicts.length ? '서로 다른 값을 먼저 정하세요.' : unsupported(p.facts, p.sourceText).length ? '근거 없는 값을 먼저 확인하세요.' : '');
  const blockGen = stopOf(post, findings);
  /** 이름을 넣고 확인한 글이라는 기록 (이름은 남기지 않는다) */
  const checked = (p: Post) => (names.length ? { at: now(), contentHash: contentHash(p) } : p.nameCheck);
  const onImages = (f: (l: Post['images']) => Post['images']) => update((p) => ({ ...p, images: f(p.images) }));
  const published = (c: ChannelId, url: string) =>
    update((p) => {
      const list = { ...p.published };
      if (url) list[c] = { url, at: list[c]?.at ?? now() };
      else delete list[c];
      return { ...p, published: list }; // 상태는 settle 이 정한다 (승인한 글 + 모든 채널 주소 = 게시 완료)
    });

  return (
    <>
      <div className="pf-top">
        <Field label="글 이름"><TextInput value={post.label} maxLength={120} onChange={(e) => update((p) => ({ ...p, label: e.target.value }))} /></Field>
        <span className="pf-why"><span role="status">{saved}</span> · 쓴 비용 ${post.costUsd.toFixed(3)}</span>
      </div>
      <Stepper steps={STEPS} from={1} step={step} shown={shown} onPick={pick} />
      {busy && <Notice tone="info" title={<span className="pf-busy"><Spinner /> {busy}</span>} action={<Button size="sm" icon={X} onClick={() => abort.current?.abort()}>취소</Button>}>본문은 20초쯤, 나머지는 10초쯤 걸립니다. 이 화면을 닫지 마세요.</Notice>}
      {error && <ErrorHelpBox error={error} retry="단추를 다시 누르세요." />}

      {needName && post.facts && shown === 1 && <section className="panel"><NameForm masked={post.maskedCustomer} onNames={onNames} /></section>}

      {shown === 1 && (
        <section className="panel">
          <h2 className="panel__title">원본 자료 <small>이름과 연락처를 가린 뒤 서버로 보내는 글 그대로입니다</small></h2>
          <pre className="pf-source">{post.sourceText}</pre>
          <div className="actions pf-end">
            {post.facts && <span className="pf-why">다시 뽑으면 아래에서 고친 값이 사라집니다.</span>}
            <Button variant={post.facts ? 'default' : 'primary'} icon={WandSparkles} disabled={!!busy || !!blocked} onClick={facts}>{post.facts ? '값 다시 뽑기' : '글 만들기'}</Button>
          </div>
        </section>
      )}

      {shown === 1 && post.facts && (
        <>
          <div className="pf-factsbox" ref={factsBox}><FactsEditor startOpen={toFacts} type={post.type} facts={post.facts} source={post.sourceText} disabled={!!busy} onChange={(f) => update((p) => ({ ...p, facts: f }))} /></div>
          <section className="panel">
            <Field label="글에 바라는 점 (선택)" hint="예: 설치 과정을 자세히, 문장을 짧게"><TextInput value={note} maxLength={NOTE_MAX} disabled={!!busy} onChange={(e) => setNote(e.target.value)} /></Field>
            <div className="actions pf-end">
              {blockGen ? <span className="pf-why">{blockGen}</span> : post.main && <span className="pf-why">{stale ? '값이 바뀌었습니다. 글을 다시 만드세요.' : '직전 글 한 벌은 남겨 두어 되돌릴 수 있습니다.'}</span>}
              <Button variant="primary" icon={post.main ? RefreshCw : WandSparkles} disabled={!!busy || !!blockGen} onClick={generate}>{post.main ? '글 다시 만들기' : '글 만들기'}</Button>
            </div>
          </section>
        </>
      )}

      {shown === 2 && post.main && (
        <>
          {def.sns === 'ask' && <CheckField checked={wantsSns(post)} disabled={!!busy} onChange={setSns}>인스타그램·페이스북에도 올리기 (요청이 있을 때만)</CheckField>}
          {!busy && (lacking || post.mainHash !== mainHashOf(post.main)) && (
            <Notice tone={lacking ? 'warn' : 'info'} role="note" action={<Button size="sm" icon={WandSparkles} disabled={!!guard()} onClick={() => run('SNS·카드 문구를 쓰는 중', (s, sig) => social(post, s, sig))}>SNS 문구 {post.social ? '다시 ' : ''}만들기</Button>}>
              {lacking ? 'SNS·공지 문구가 아직 없습니다.' : '본문을 고친 뒤 SNS·공지 문구를 다시 만들지 않았습니다.'}{guard() && ` ${needName ? '다시 만들려면 아래 자동 점검에서 고객사 이름을 먼저 넣으세요.' : guard()}`}
            </Notice>
          )}
          <CheckPanel
            post={post} findings={findings} names={names} disabled={!!busy} onNames={onNames}
            onOverride={(f) => update((p) => ({ ...p, overrides: [...p.overrides, { code: f.code, text: f.text, by: '', at: now() }] }))}
            onApprove={() => run('승인하는 중', () => onApprove({ ...post, nameCheck: checked(post) }))}
          />
          {/* 사진이 없다는 주의 바로 아래에서 넣을 수 있게 점검과 복사 사이에 둔다 */}
          <Fold summary={def.images.length ? '사진·링크 고치기' : '링크 고치기'} className="fold"><ImagesEditor post={post} disabled={!!busy} onUploading={onUploading} onImages={onImages} onChange={(v) => update((p) => ({ ...p, ...v }))} /></Fold>
          <ChannelTabs post={post} blocked={busy ? '글을 만드는 중입니다.' : errors ? `점검 오류 ${errors}개를 없애면 복사할 수 있습니다.` : !post.social ? 'SNS·카드 문구를 만들면 복사할 수 있습니다.' : ''} busy={!!busy} onPublished={published} onEdit={(path, text) => update((p) => writeAt(p, path, text))} onFact={() => pick(1, true)} history={history} />
          <ContentEditor post={post} disabled={!!busy} onMain={(main) => update((p) => ({ ...p, main }))} onSocial={(so) => update((p) => ({ ...p, social: so }))} onRevise={revise} guard={guard} />
          {post.prevContent && <div className="actions pf-end"><Button icon={Undo2} disabled={!!busy} onClick={() => update(swapPrev)}>직전 글과 바꾸기</Button></div>}
        </>
      )}
    </>
  );
}
