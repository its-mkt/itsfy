import { useCallback, useEffect, useRef, useState } from 'react';
import { AppBrand, AppHeader, AppShell, HeaderNav, Notice, Spinner, StatusBadge, ToastHost, showToast } from '@its-mkt/its-ui';
import { type NoteHealth, type NoteKind, TRANSCRIPT_MAX } from '../../shared/note';
import { BUDGET_WARN_RATIO } from '../../shared/ops';
import DropGuard from '../components/DropGuard';
import ErrorHelpBox from '../components/ErrorHelpBox';
import LoginPanel, { AccessChecking } from '../components/LoginPanel';
import ProfileMenu from '../components/ProfileMenu';
import ToolSidebar from '../components/ToolSidebar';
import { AUTH, fetchNoteHealth } from '../lib/api';
import { inApp } from '../lib/menu';
import { supabase } from '../lib/supabase';
import { useShell, useToolWork } from '../lib/toolShell';
import { pageNow, toolNow, urlOf } from '../lib/tools';
import { useAccess } from '../lib/useAccess';
import logo from '../assets/pagefy.svg';
import { makeDoc, reviewReport } from './lib/makeDoc';
import { type Note, getNote, newNote, putNote, titleOf } from './lib/noteDb';
import { type Progress, lineText, transcribe } from './lib/transcribe';
import ListenDialog, { WorkBar } from './components/ListenDialog';
import { progressText } from './components/Listening';
import NewNote from './components/NewNote';
import NoteHelp from './components/NoteHelp';
import NoteList from './components/NoteList';
import NotePage from './components/NotePage';
import './notefy.scss';

const INTRO = { name: 'Notefy', lead: '회의·통화 녹음을 받아써서 문서로 정리합니다.', point: '녹음 파일은 이 PC 브라우저 안에서만 읽음' };

/** 주소: /notefy/(새 녹음) · list/ · help/ · note/?id=<문서> (shared/pages.ts) */
const route = () => {
  const page = pageNow('notefy');
  const id = new URLSearchParams(window.location.search).get('id') ?? '';
  return page === 'note' ? (id ? { view: page, id } : { view: 'list', id: '' }) : { view: page || 'new', id: '' };
};
const noteUrl = (id: string) => `${urlOf('notefy', 'note')}?id=${encodeURIComponent(id)}`;
const textOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function NoteApp() {
  const { session, role, allowed, gate } = useAccess(AUTH);
  const by = session?.user.id ?? '';
  const [at, setAt] = useState(route);
  const [note, setNote] = useState<Note | null>(null);
  const [health, setHealth] = useState<NoteHealth | null>(null);
  const [healthError, setHealthError] = useState('');
  const [error, setError] = useState('');
  /** 받아쓰는 중 — 다른 메뉴·도구로 가도 계속한다. 한 번에 하나 */
  const [job, setJob] = useState<{ id: string; progress: Progress } | null>(null);
  /** 문서로 정리하거나 보고서를 검토하는 중. 한 번에 하나 */
  const [making, setMaking] = useState<{ id: string; what: 'doc' | 'review'; status: string } | null>(null);
  /** 받아쓰는 창(ListenDialog)의 문서 — 창을 닫아도 일이 남았으면 두고 알림(WorkBar)으로 다시 연다 */
  const [sheet, setSheet] = useState<Note | null>(null);
  const [open, setOpen] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;
  const { at: tool } = useShell();
  const [failed, setFailed] = useState<{ id: string; what: 'listen' | 'doc' | 'review'; message: string } | null>(null);
  const stopJob = useRef<AbortController | null>(null);
  const stopDoc = useRef<AbortController | null>(null);
  /** 이번에 열어 본 문서의 최신 값 — 받아쓰기는 화면에 없는 문서도 고친다 */
  const live = useRef(new Map<string, Note>());
  /** 다시 들어 보기용 녹음 주소 — 이 화면을 닫으면 사라진다 */
  const sounds = useRef(new Map<string, string>());

  const go = useCallback((url: string) => {
    window.history.pushState(null, '', url);
    setAt(route());
  }, []);
  const save = useCallback((n: Note) => {
    live.current.set(n.id, n);
    setNote((c) => (c?.id === n.id ? n : c));
    setSheet((c) => (c?.id === n.id ? n : c));
    putNote(n).then(() => setError(''), (e) => setError(`문서를 이 브라우저에 저장하지 못했습니다: ${textOf(e)}`));
  }, []);
  const update = useCallback((id: string, v: Partial<Note>) => {
    const n = live.current.get(id);
    if (n) save({ ...n, ...v, updatedAt: Date.now() });
  }, [save]);

  useEffect(() => {
    const on = () => {
      setOpen(false); // 뒤로 가면 창부터 닫는다 (일은 이어진다)
      if (toolNow() === 'notefy') setAt(route());
    };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  useEffect(() => {
    if (allowed) fetchNoteHealth().then((h) => (setHealth(h), setHealthError('')), (e) => setHealthError(textOf(e)));
  }, [allowed]);
  useEffect(() => {
    if (!allowed || at.view !== 'note') return;
    setError('');
    const known = live.current.get(at.id);
    if (known) return setNote(known);
    setNote(null);
    let on = true;
    getNote(at.id, by).then((n) => {
      if (!on) return;
      if (!n) return setError('이 브라우저에 없는 문서입니다. 문서를 만든 PC와 브라우저에서 여세요.');
      live.current.set(n.id, n);
      setNote(n);
    }, (e) => on && setError(`문서를 읽지 못했습니다: ${textOf(e)}`));
    return () => void (on = false);
  }, [at, allowed, by]);
  useEffect(() => {
    if (!job && !making) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [job, making]);

  // 그 문서 페이지에 와 있고 할 일도 끝났으면 알림은 필요 없다
  useEffect(() => {
    if (at.view === 'note' && at.id === sheet?.id && !job && !making) setSheet(null);
  }, [at, sheet?.id, job, making]);

  /** 마지막에 일을 시킨 문서 — 다른 도구에 갔다 오면 보던 문서나, 알림이 있는 첫 화면으로 */
  const worked = useRef('');
  useToolWork('notefy', job || making ? '작업 중' : failed ? '확인 필요' : '', { busy: () => !!job || !!making, back: () => (at.view === 'note' ? noteUrl(at.id) : sheet ? urlOf('notefy') : noteUrl(worked.current)) });

  const start = async (file: File, kind: NoteKind) => {
    const n = newNote(file, kind, by);
    const { id } = n;
    const ac = new AbortController();
    worked.current = id;
    stopJob.current = ac;
    sounds.current.set(id, URL.createObjectURL(file));
    setFailed(null);
    setJob({ id, progress: { step: 'open' } });
    setSheet(n);
    setOpen(true);
    save(n);
    try {
      await transcribe(file, {
        progress: (progress) => !ac.signal.aborted && setJob({ id, progress }),
        opened: (seconds) => update(id, { seconds }),
        line: (l) => {
          const old = live.current.get(id)?.transcript;
          update(id, { transcript: `${old ? `${old}\n` : ''}${lineText(l)}` });
        },
      }, ac.signal);
      update(id, { complete: true });
    } catch (e) {
      if (!ac.signal.aborted) setFailed({ id, what: 'listen', message: textOf(e) });
    } finally {
      stopJob.current = null;
      setJob(null);
    }
  };
  const make = async (n: Note, what: 'doc' | 'review') => {
    const ac = new AbortController();
    worked.current = n.id;
    stopDoc.current = ac;
    setFailed(null);
    const status = (s: string) => setMaking({ id: n.id, what, status: s });
    status(what === 'review' ? '받아쓴 글과 대조하는 중…' : '문서로 정리하는 중…');
    const spent = (usd: number) => (live.current.get(n.id)?.costUsd ?? 0) + usd;
    try {
      const { costUsd, ...made } = await (what === 'review' ? reviewReport : makeDoc)(n, status, ac.signal);
      update(n.id, { ...made, costUsd: spent(costUsd) });
      if (what === 'review') return;
      if (openRef.current && toolNow() === 'notefy') {
        setOpen(false);
        go(noteUrl(n.id));
        window.scrollTo({ top: 0 });
      } else if (new URLSearchParams(window.location.search).get('id') !== n.id) showToast(`「${titleOf(n)}」을 문서로 정리했습니다.`);
    } catch (e) {
      const usd = (e as { usage?: { costUsd?: number } } | null)?.usage?.costUsd;
      if (usd) update(n.id, { costUsd: spent(usd) });
      if (!ac.signal.aborted) setFailed({ id: n.id, what, message: textOf(e) });
    } finally {
      setMaking(null);
    }
  };
  const gone = (id: string) => {
    if (job?.id === id) stopJob.current?.abort();
    if (making?.id === id) stopDoc.current?.abort();
    live.current.delete(id);
    const url = sounds.current.get(id);
    if (url) URL.revokeObjectURL(url);
    sounds.current.delete(id);
    setNote((c) => (c?.id === id ? null : c));
    setSheet((c) => (c?.id === id ? null : c));
  };
  const close = () => {
    setOpen(false);
    if (!job && !making) setSheet(null); // 남은 일이 없으면 문서 목록에서 연다
  };
  const offOf = (n: Note) =>
    off || (making && making.id !== n.id ? '다른 문서를 정리하는 중입니다. 끝난 뒤에 누르세요.' : n.transcript.length > TRANSCRIPT_MAX ? `받아쓴 글이 ${TRANSCRIPT_MAX.toLocaleString()}자를 넘습니다. 필요 없는 부분을 지우세요.` : '');
  /** 받아쓰는 창·알림에 같이 넘기는 값 */
  const sheetOf = (n: Note) => ({
    note: n, progress: job?.id === n.id ? job.progress : null, making: making?.id === n.id ? making.status : null, failed: failed?.id === n.id ? failed : null,
    onOpen: () => (setOpen(false), go(noteUrl(n.id)), window.scrollTo({ top: 0 })),
  });

  const menu = ([['new', '새 녹음', urlOf('notefy')], ['list', '문서 목록', urlOf('notefy', 'list')], ['help', '도움말', urlOf('notefy', 'help')]] as const)
    .map(([key, label, href]) => ({ key, label, href, onClick: inApp(() => go(href)) }));
  const b = health?.budget;
  /** 문서로 정리할 수 없는 이유 — 받아쓰기는 서버 없이도 된다 */
  const off = healthError ? '정리 서버에 연결하지 못했습니다. 받아쓰기는 할 수 있습니다.'
    : !health ? '정리 서버를 확인하는 중입니다.'
      : health.mock ? ''
        : !health.hasKey ? '서버에 API 키가 없습니다. 관리자에게 등록을 요청하세요.'
          : b?.blocked ? '이번 달 사용 한도에 닿아 정리할 수 없습니다. 관리자에게 해제를 요청하세요.' : '';

  return (
    <AppShell
      className="app"
      sidebar={allowed ? <ToolSidebar current="notefy" menu={menu} view={at.view} onHome={() => go(urlOf('notefy'))} /> : undefined}
      header={
        <AppHeader
          className="header" navCentered={false}
          title={allowed ? 'Notefy' : undefined}
          brand={allowed ? undefined : <AppBrand icon={<img src={logo} alt="" />} name={<span role="heading" aria-level={1}>Notefy</span>} href={urlOf('notefy')} />}
          nav={allowed && <HeaderNav aria-label="메뉴" active={at.view} items={menu} />}
          actions={
            <>
              {health?.mock && <StatusBadge level="warn" size="sm">MOCK 모드 (Claude 호출 안 함)</StatusBadge>}
              {health && !health.mock && (
                <span className="badge header__info">
                  <span>{health.model}</span>
                  {b && <><span className="header__info-sep" aria-hidden="true" /><span>남은 한도 ${Math.max(0, b.capUsd - b.spentUsd).toFixed(1)} / ${b.capUsd}</span></>}
                </span>
              )}
              {AUTH && session && (
                <ProfileMenu
                  user={{ email: session.user.email ?? '', name: session.user.user_metadata?.name, avatarUrl: session.user.user_metadata?.avatar_url || undefined }}
                  onLogout={() => void supabase.auth.signOut()}
                />
              )}
            </>
          }
        />
      }
    >
      <DropGuard />
      <ToastHost />
      {gate === 'checking' && <AccessChecking />}
      <div className="app__main pf nf">
        {gate === 'login' ? (
          <LoginPanel session={session} role={role} intro={INTRO} />
        ) : allowed && (
          <>
            {error && <ErrorHelpBox error={error} />}
            {healthError && at.view !== 'help' && <ErrorHelpBox title="정리 서버에 연결하지 못했습니다" error={healthError} note="받아쓰기는 이 브라우저에서 하므로 그대로 쓸 수 있습니다." />}
            {b && (b.blocked || (!b.unblocked && b.spentUsd >= b.capUsd * BUDGET_WARN_RATIO)) && (
              <Notice tone={b.blocked ? 'error' : 'warn'}>{b.blocked ? '이번 달 사용 한도에 닿아 문서로 정리할 수 없습니다. 받아쓰기와 저장한 문서는 그대로 쓸 수 있습니다.' : '이번 달 사용액이 한도의 80%를 넘었습니다. Pagefy·Postfy 와 함께 쓰는 한도입니다.'}</Notice>
            )}
            {sheet && !open && (at.view === 'new' || at.view === 'list') && <WorkBar {...sheetOf(sheet)} onShow={() => setOpen(true)} />}
            {/* 창은 화면 맨 위에 뜨므로 다른 도구를 보는 동안에는 띄우지 않는다 */}
            {sheet && open && tool === 'notefy' && (
              <ListenDialog
                {...sheetOf(sheet)} off={offOf(sheet)} onChange={(v) => update(sheet.id, v)} onMake={() => void make(sheet, 'doc')}
                onStopListen={() => stopJob.current?.abort()} onStopMake={() => stopDoc.current?.abort()} onClose={close}
              />
            )}
            {at.view === 'new' && <NewNote busy={!!job} onStart={start} />}
            {at.view === 'help' && <NoteHelp />}
            {at.view === 'list' && <NoteList by={by} working={job && { id: job.id, text: progressText(job.progress) }} making={making?.id} href={noteUrl} onOpen={(id) => (sheet?.id === id && (job?.id === id || making?.id === id) ? setOpen(true) : go(noteUrl(id)))} onNew={() => go(urlOf('notefy'))} onGone={gone} />}
            {at.view === 'note' && note?.id !== at.id && !error && <p className="pf-why" role="status"><Spinner /> 문서를 읽는 중</p>}
            {at.view === 'note' && note?.id === at.id && (
              <NotePage
                key={note.id} note={note} sound={sounds.current.get(note.id)}
                progress={job?.id === note.id ? job.progress : null} making={making?.id === note.id ? making : null}
                failed={failed?.id === note.id ? failed : null}
                off={offOf(note)}
                onChange={(v) => update(note.id, v)} onMake={() => void make(note, 'doc')} onReview={() => void make(note, 'review')}
                onStopListen={() => stopJob.current?.abort()} onStopMake={() => stopDoc.current?.abort()} onNew={() => go(urlOf('notefy'))}
              />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
