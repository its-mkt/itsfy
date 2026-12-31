import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, RefreshCw, Undo2, WandSparkles, X } from 'lucide-react';
import { Button, Field, Notice, Spinner, TextInput } from '@its-mkt/its-ui';
import { type ChannelId, type Post, type Section, NOTE_MAX, factsForWriting, hashOf, unsupported } from '../../../shared/post';
import { PREV, checkPost, contentHash, nameIn } from '../../../shared/postCheck';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import Stepper from '../../components/Stepper';
import { Fold } from '../../components/ui';
import { costOf, extractFacts, reviseSection, writeMain, writeSocial } from '../lib/postApi';
import { now, swapPrev, withFacts, withMain, withSocial } from '../lib/post';
import FactsEditor from './FactsEditor';
import ContentEditor from './ContentEditor';
import ImagesEditor from './ImagesEditor';
import CheckPanel from './CheckPanel';
import NameForm from './NameForm';
import ChannelTabs from './ChannelTabs';

const STEPS = ['원자료', '사실 확인', '글 고치기', '점검·복사'] as const;
interface Props {
  post: Post;
  names: string[];
  onNames: (n: string[]) => void;
  /** 늘 최신 글에 덧쓴다 (만드는 동안 고친 것을 잃지 않게) */
  update: (f: (p: Post) => Post) => void;
  onApprove: (p: Post) => Promise<void>;
  onBusy: (b: boolean) => void;
  /** 방금 만든 글의 id */
  fresh: { current: string };
  /** 저장 상태 글자 */
  saved: string;
  /** 새로 만들 수 없는 이유 (월 한도 등) */
  blocked: string;
}

export default function PostPage({ post, names, onNames, update, onApprove, onBusy, fresh, saved, blocked }: Props) {
  /** 방금 만든 글은 먼저 읽게 한다 — 「점검·복사로」를 눌러야 다음 단계 */
  const [unread, setUnread] = useState(false);
  const step = post.main ? (unread ? 3 : 4) : post.facts ? 2 : 1;
  const [shown, setShown] = useState(step);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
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
    run('사실을 뽑는 중', async (s, sig) => {
      const r = await extractFacts({ type: post.type, sourceText: post.sourceText }, s, sig);
      update((p) => ({ ...withFacts(p, r.value), costUsd: p.costUsd + r.costUsd }));
      setShown(2);
    });
  const social = async (p: Post, s: (m: string) => void, sig: AbortSignal) => {
    const r = await writeSocial({ part: 'social', type: p.type, facts: p.facts!, main: p.main! }, s, sig);
    update((x) => ({ ...withSocial(x, r.value), costUsd: x.costUsd + r.costUsd }));
  };
  /** 확인하고 누르면 본문 → SNS·카드 → 점검까지 이어서 */
  const generate = () =>
    run('본문을 쓰는 중', async (s, sig) => {
      const f = post.facts!;
      const r = await writeMain({ part: 'main', type: post.type, facts: f, note: note.trim() || undefined }, s, sig);
      const next = withMain({ ...post, factsConfirmedAt: now() }, r.value);
      update((p) => ({ ...withMain({ ...p, factsConfirmedAt: now() }, r.value), costUsd: p.costUsd + r.costUsd }));
      setNote('');
      setBusy('SNS·카드 문구를 쓰는 중');
      setUnread(true);
      setShown(3);
      await social(next, (m) => setBusy(`SNS·카드 문구를 쓰는 중 — ${m}`), sig);
    });
  const revise = (sec: Section, n: string) =>
    run(`「${sec.heading}」을 다시 쓰는 중`, async (s, sig) => {
      const r = await reviseSection({ type: post.type, facts: post.facts!, section: sec, note: n }, s, sig);
      update((p) => (p.main ? { ...p, main: { ...p.main, sections: p.main.sections.map((x) => (x.id === sec.id ? r.value : x)) }, costUsd: p.costUsd + r.costUsd } : p));
    });

  // 새 글은 열자마자 사실을 뽑는다 (다시 열었을 때는 단추로)
  useEffect(() => {
    if (fresh.current !== post.id || post.facts) return;
    fresh.current = '';
    void facts();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 단계를 옮기면 맨 위부터 보인다
  useEffect(() => {
    window.scrollTo(0, 0); // 값을 돌려주지 않는다 — 요즘 크롬은 Promise 를 돌려줘 React 가 정리 함수로 부르다 멈춘다
  }, [shown]);

  const stale = !!post.main && !!post.facts && post.factsHash !== hashOf(factsForWriting(post.facts));
  // Claude 에게 보내기 전에 실명이 섞였는지 본다. 이름을 모르면(글을 새로 열었을 때) 먼저 받는다
  const needName = !names.length && !post.noCustomer && !post.revealCustomer;
  const leak = findings.find((f) => f.code === 'C01' && f.where !== PREV);
  const guard = (n = '') =>
    blocked ? blocked
    : needName ? '위에 고객사 이름을 먼저 넣으세요. 실명이 섞여 나가지 않는지 확인합니다.'
    : leak ? `${leak.where}에 고객사 실명이 있습니다. 가린 이름으로 바꾸세요.`
    : nameIn(n, names) ? '요청에 고객사 실명이 있습니다. 「고객사」로 바꿔 쓰세요.' : '';
  const blockGen = !post.facts ? '' : guard(note) ? guard(note) : post.facts.conflicts.length ? '서로 다른 값을 먼저 정하세요.' : unsupported(post.facts, post.sourceText).length ? '근거 없는 값을 먼저 확인하세요.' : '';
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
      <Stepper steps={STEPS} from={1} step={step} shown={shown} onPick={setShown} />
      {busy && <Notice tone="info" title={<span className="pf-busy"><Spinner /> {busy}</span>} action={<Button size="sm" icon={X} onClick={() => abort.current?.abort()}>취소</Button>}>본문은 20초쯤, 나머지는 10초쯤 걸립니다. 이 화면을 닫지 마세요.</Notice>}
      {error && <ErrorHelpBox error={error} retry="단추를 다시 누르세요." />}

      {needName && post.facts && (shown === 2 || shown === 3) && <section className="panel"><NameForm masked={post.maskedCustomer} onNames={onNames} /></section>}

      {shown === 1 && (
        <section className="panel">
          <h2 className="panel__title">가린 원자료 <small>서버로 보내는 글 그대로입니다</small></h2>
          <pre className="pf-source">{post.sourceText}</pre>
          <div className="actions pf-end">
            {post.facts && <span className="pf-why">다시 뽑으면 고친 사실이 사라집니다.</span>}
            <Button variant={post.facts ? 'default' : 'primary'} icon={WandSparkles} disabled={!!busy || !!blocked} onClick={facts}>{post.facts ? '사실 다시 뽑기' : '사실 뽑기'}</Button>
          </div>
        </section>
      )}

      {shown === 2 && post.facts && (
        <>
          <FactsEditor type={post.type} facts={post.facts} source={post.sourceText} disabled={!!busy} onChange={(f) => update((p) => ({ ...p, facts: f }))} />
          <section className="panel">
            <Field label="글에 바라는 점 (선택)" hint="예: 설치 과정을 자세히, 문장을 짧게"><TextInput value={note} maxLength={NOTE_MAX} disabled={!!busy} onChange={(e) => setNote(e.target.value)} /></Field>
            <div className="actions pf-end">
              {blockGen ? <span className="pf-why">{blockGen}</span> : post.main && <span className="pf-why">{stale ? '사실이 바뀌었습니다. 글을 다시 만드세요.' : '직전 글 한 벌은 남겨 두어 되돌릴 수 있습니다.'}</span>}
              <Button variant="primary" icon={post.main ? RefreshCw : WandSparkles} disabled={!!busy || !!blockGen} onClick={generate}>{post.main ? '확인하고 글 다시 만들기' : '확인하고 글 만들기'}</Button>
            </div>
          </section>
        </>
      )}

      {shown === 3 && post.main && (
        <>
          <ContentEditor post={post} disabled={!!busy} onMain={(main) => update((p) => ({ ...p, main }))} onSocial={(so) => update((p) => ({ ...p, social: so }))} onRevise={revise} guard={guard} />
          <ImagesEditor post={post} disabled={!!busy} onImages={onImages} onChange={(v) => update((p) => ({ ...p, ...v }))} />
          <div className="actions pf-end">
            {post.prevContent && <Button icon={Undo2} disabled={!!busy} onClick={() => update(swapPrev)}>직전 글과 바꾸기</Button>}
            <Button variant="primary" icon={ArrowRight} iconPosition="end" disabled={!!busy} onClick={() => { setUnread(false); setShown(4); }}>점검·복사로</Button>
          </div>
        </>
      )}

      {shown === 4 && post.main && (
        <>
          {!busy && (!post.social || post.mainHash !== hashOf(post.main)) && (
            <Notice tone={post.social ? 'info' : 'warn'} role="note" action={<Button size="sm" icon={WandSparkles} disabled={!!guard()} onClick={() => run('SNS·카드 문구를 쓰는 중', (s, sig) => social(post, s, sig))}>SNS 문구 {post.social ? '다시 ' : ''}만들기</Button>}>
              {post.social ? '본문을 고친 뒤 SNS·카드 문구를 다시 만들지 않았습니다.' : 'SNS·카드 문구가 아직 없습니다.'}{guard() && ` ${needName ? '다시 만들려면 아래 자동 점검에서 고객사 이름을 먼저 넣으세요.' : guard()}`}
            </Notice>
          )}
          <CheckPanel
            post={post} findings={findings} names={names} disabled={!!busy} onNames={onNames}
            onOverride={(f) => update((p) => ({ ...p, overrides: [...p.overrides, { code: f.code, text: f.text, by: '', at: now() }] }))}
            onReview={() => update((p) => ({ ...p, status: 'review', nameCheck: checked(p) }))}
            onApprove={() => run('승인하는 중', () => onApprove({ ...post, nameCheck: checked(post) }))}
          />
          {/* 사진이 없다는 주의 바로 아래에서 넣을 수 있게 점검과 복사 사이에 둔다 */}
          <Fold summary="사진·링크 고치기" className="fold" defaultOpen={!post.images.length}><ImagesEditor post={post} disabled={!!busy} onImages={onImages} onChange={(v) => update((p) => ({ ...p, ...v }))} /></Fold>
          <ChannelTabs post={post} blocked={busy ? '글을 만드는 중입니다.' : errors ? `점검 오류 ${errors}개를 없애면 복사할 수 있습니다.` : !post.social ? 'SNS·카드 문구를 만들면 복사할 수 있습니다.' : ''} onPublished={published} />
        </>
      )}
    </>
  );
}
