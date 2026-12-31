import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { AppBrand, AppHeader, AppShell, Button, HeaderNav, Notice, Spinner, StatusBadge } from '@its-mkt/its-ui';
import type { Post, PostHealth } from '../../shared/post';
import { BUDGET_WARN_RATIO } from '../../shared/ops';
import { checkPost, settle } from '../../shared/postCheck';
import ErrorHelpBox from '../components/ErrorHelpBox';
import LoginPanel, { AccessChecking } from '../components/LoginPanel';
import ProfileMenu from '../components/ProfileMenu';
import ToolSidebar from '../components/ToolSidebar';
import { AUTH, CLOUD } from '../lib/api';
import { inApp } from '../lib/menu';
import { useToolWork } from '../lib/toolShell';
import { pageNow, toolNow, urlOf } from '../lib/tools';
import { supabase } from '../lib/supabase';
import { useAccess } from '../lib/useAccess';
import logo from '../assets/pagefy.svg';
import { approvePost, createPost, fetchPostHealth, getPost, isConflict, savePost } from './lib/postApi';
import { moveLocalPosts } from './lib/legacy';
import { type SaveState, Saver } from './lib/saver';
import SourceForm from './components/SourceForm';
import PostHelp from './components/PostHelp';
import PostList from './components/PostList';
import PostPage from './components/PostPage';
import './postfy.scss';

const INTRO = { name: 'Postfy', lead: '구축사례·기술자료·기업소식·프로모션 자료를 채널별 글로 바꿉니다.', point: '고객사 이름은 이 PC 브라우저 안에서 가림' };

/** 주소: /postfy/(새 글) · list/ · help/ · post/?id=<글> (shared/pages.ts) */
const route = () => {
  const page = pageNow('postfy');
  const id = new URLSearchParams(window.location.search).get('id') ?? '';
  return page === 'post' ? (id ? { view: page, id } : { view: 'list', id: '' }) : { view: page || 'new', id: '' };
};
const postUrl = (id: string) => `${urlOf('postfy', 'post')}?id=${encodeURIComponent(id)}`;
type Save = SaveState | { state: 'held'; where: string };
const SAVE_TEXT: Partial<Record<Save['state'], string>> = { saved: '저장됨', waiting: '저장 대기 중', saving: '저장하는 중' };

export default function PostApp() {
  const { session, role, allowed, gate } = useAccess(AUTH);
  const [at, setAt] = useState(route);
  const [post, setPost] = useState<Post | null>(null);
  const [health, setHealth] = useState<PostHealth | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** 사진을 올리거나 지우는 중 */
  const [uploading, setUploading] = useState(false);
  const [save, setSave] = useState<Save>({ state: 'saved' });
  /** 고객사 실명 — 이 화면 메모리에만. 저장·전송하지 않는다 */
  const [names, setNames] = useState<Record<string, string[]>>({});
  /** 새 글에 적던 내용이 있는지 — 메뉴나 도구를 옮겨도 남긴다 (실명이 있어 저장하지 않고 화면에만 둔다). 글을 만들면 formNo 를 올려 비운다 */
  const [draft, setDraft] = useState(false);
  const [formNo, setFormNo] = useState(0);
  const saver = useRef<Saver | null>(null);
  /** 저장할 것이 없는 글 (서버에서 받은 그대로이거나 이미 저장을 맡긴 것) */
  const clean = useRef<Post | null>(null);
  /** 지금 열어 둔 글 — 이미 받았으면 다시 읽지 않는다 */
  const opened = useRef('');
  /** 방금 만든 글 — 열자마자 글을 만든다 */
  const fresh = useRef({ id: '', note: '' });
  const held = useRef(false);
  /** 새 글을 서버에 만드는 중 */
  const creating = useRef(false);
  /** 다른 도구를 보는 사이 만들어진 글의 주소 — 돌아오면 연다 */
  const later = useRef('');

  const go = useCallback((url: string) => {
    if (toolNow() !== 'postfy') return void (later.current = url); // 기다리는 사이 다른 도구로 갔으면 그 화면을 바꾸지 않는다
    window.history.pushState(null, '', url);
    setAt(route());
  }, []);
  const flush = useCallback(async () => {
    await saver.current?.flush();
  }, []);
  const show = useCallback((p: Post) => {
    const s: Saver = new Saver(p.id, p.updatedAt, savePost, (x) => saver.current === s && setSave(x));
    saver.current = s;
    clean.current = p;
    opened.current = p.id;
    held.current = false;
    setSave({ state: 'saved' });
    setPost(p);
  }, []);
  const load = useCallback(async (id: string, live: () => boolean) => {
    await saver.current?.flush();
    const p = await getPost(id);
    if (live()) show(p);
  }, [show]);

  useEffect(() => {
    const on = () => {
      if (toolNow() !== 'postfy') return;
      if (later.current && !pageNow('postfy')) window.history.replaceState(null, '', later.current);
      later.current = '';
      setAt(route());
    };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  useEffect(() => {
    if (!allowed) return;
    fetchPostHealth().then((h) => {
      setHealth(h);
      // 1단계에 이 브라우저에만 저장한 글을 옮긴다 (로컬 서버로 쓸 때만 있었다)
      if (!CLOUD && !h.mock) moveLocalPosts().catch((e) => console.warn('[postfy] 옛 글 옮기기 실패', e));
    }, (e: Error) => setError(e.message));
  }, [allowed]);
  useEffect(() => {
    if (!allowed) return;
    setError('');
    if (at.view !== 'post') return void (opened.current = '');
    if (opened.current === at.id) return;
    // 저장하지 못한 고침이 있으면 서버 글로 덮지 않는다
    if (saver.current?.id === at.id && (held.current || saver.current.dirty)) return void (opened.current = at.id);
    let live = true;
    setPost((p) => (p?.id === at.id ? p : null));
    load(at.id, () => live).catch((e: Error) => live && setError(e.message));
    return () => void (live = false);
  }, [at, allowed, load]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!busy && !uploading && !draft && !saver.current?.dirty && !held.current) return;
      void saver.current?.flush();
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy, uploading, draft]);

  const saving = save.state === 'waiting' || save.state === 'saving';
  useToolWork('postfy', busy || uploading || saving ? '작업 중' : save.state !== 'saved' || draft ? '저장 안 됨' : '', {
    busy: () => busy || uploading || draft || creating.current || !!saver.current?.dirty || held.current,
    back: () => (post && !creating.current && !(draft && at.view === 'new') ? postUrl(post.id) : urlOf('postfy')),
  });

  // 바뀌면 저장을 맡긴다. 글에 고객사 실명이 있으면 지울 때까지 보내지 않는다
  const mine = post ? names[post.id] : undefined;
  useEffect(() => {
    if (!post || clean.current === post || saver.current?.id !== post.id) return;
    const real = mine?.length ? checkPost(post, { names: mine }).filter((f) => f.code === 'C01') : [];
    held.current = real.length > 0;
    if (held.current) return setSave({ state: 'held', where: [...new Set(real.map((f) => f.where))].join(', ') });
    clean.current = post;
    saver.current.change(post);
  }, [post, mine]);
  const update = useCallback((id: string, f: (p: Post) => Post) => setPost((p) => (p?.id === id ? settle(p, f(p)) : p)), []);

  const start = async (p: Post, n: string[], note: string) => {
    creating.current = true;
    try {
      await saver.current?.flush();
      const made = await createPost(p);
      fresh.current = { id: made.id, note };
      setNames((m) => ({ ...m, [made.id]: n }));
      show(made);
      setDraft(false);
      setFormNo((x) => x + 1);
      go(postUrl(made.id));
    } finally {
      creating.current = false;
    }
  };
  const approve = async (p: Post) => {
    const s = saver.current!;
    clean.current = p;
    setPost(p);
    s.change(p);
    if (!(await s.flush())) throw new Error('글을 저장하지 못해 승인하지 않았습니다. 위의 저장 안내를 먼저 확인하세요.');
    try {
      const done = await approvePost(p.id, s.updatedAt);
      s.rebase(done.updatedAt);
      clean.current = done;
      setPost(done);
    } catch (e) {
      if (isConflict(e)) return setSave({ state: 'conflict', message: (e as Error).message });
      throw e;
    }
  };
  const reload = () => {
    // 내 고침은 버리고 서버 글로
    saver.current = null;
    held.current = false;
    getPost(at.id).then(show, (e: Error) => setError(e.message));
  };

  const locked = (f: () => void) => () => !busy && f();
  const menu = [
    { key: 'new', label: '새 글', href: urlOf('postfy'), onClick: inApp(locked(() => go(urlOf('postfy')))) },
    { key: 'list', label: '글 목록', href: urlOf('postfy', 'list'), onClick: inApp(locked(() => go(urlOf('postfy', 'list')))) },
    { key: 'help', label: '도움말', href: urlOf('postfy', 'help'), onClick: inApp(locked(() => go(urlOf('postfy', 'help')))) },
  ];
  const b = health?.budget;
  const off = !health ? '생성 서버를 확인하는 중입니다.' : health.mock ? '' : !health.hasKey ? '서버에 API 키가 없습니다. 관리자에게 등록을 요청하세요.' : b?.blocked ? '이번 달 사용 한도에 닿아 새로 만들 수 없습니다. 관리자에게 해제를 요청하세요.' : '';

  return (
    <AppShell
      className="app"
      sidebar={allowed ? <ToolSidebar current="postfy" menu={menu} view={at.view} onHome={locked(() => go(urlOf('postfy')))} homeBusy={busy} /> : undefined}
      header={
        <AppHeader
          className="header" navCentered={false}
          title={allowed ? 'Postfy' : undefined}
          brand={allowed ? undefined : <AppBrand icon={<img src={logo} alt="" />} name={<span role="heading" aria-level={1}>Postfy</span>} href={urlOf('postfy')} />}
          nav={allowed && <HeaderNav aria-label="메뉴" active={at.view} items={menu} />}
          actions={
            <>
              {health?.mock && <StatusBadge level="warn" size="sm">MOCK 모드 (Claude 호출 안 함)</StatusBadge>}
              {!!health?.ruleCopies?.length && <StatusBadge level="warn" size="sm" title={health.ruleCopies.join(', ')}>글쓰기 규칙: 원본 대신 사본 사용 ({health.ruleCopies.length}개)</StatusBadge>}
              {health && !health.mock && (
                <span className="badge header__info">
                  <span>{health.model}</span>
                  {health.rulesAt && <><span className="header__info-sep" aria-hidden="true" /><span>규칙 {new Date(health.rulesAt).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })} 수정본</span></>}
                  {b && <><span className="header__info-sep" aria-hidden="true" /><span>남은 한도 ${Math.max(0, b.capUsd - b.spentUsd).toFixed(1)} / ${b.capUsd}</span></>}
                </span>
              )}
              {AUTH && session && (
                <ProfileMenu
                  user={{ email: session.user.email ?? '', name: session.user.user_metadata?.name, avatarUrl: session.user.user_metadata?.avatar_url || undefined }}
                  onLogout={() => void flush().then(() => supabase.auth.signOut())}
                />
              )}
            </>
          }
        />
      }
    >
      {gate === 'checking' && <AccessChecking />}
      <div className="app__main pf">
        {gate === 'login' ? (
          <LoginPanel session={session} role={role} intro={INTRO} />
        ) : allowed && (
          <>
            {error && <ErrorHelpBox error={error} />}
            {health?.mock && at.view === 'new' && <Notice tone="warn" role="note">예시 응답입니다. 글 품질을 볼 때는 MOCK 없이 켜세요.</Notice>}
            {b && !health?.mock && (b.blocked || (!b.unblocked && b.spentUsd >= b.capUsd * BUDGET_WARN_RATIO)) && (
              <Notice tone={b.blocked ? 'error' : 'warn'}>{b.blocked ? '이번 달 사용 한도에 닿아 새로 만들 수 없습니다. 저장한 글은 그대로 열고 고치고 복사할 수 있습니다.' : '이번 달 사용액이 한도의 80%를 넘었습니다. Pagefy 와 함께 쓰는 한도입니다.'}</Notice>
            )}
            <div hidden={at.view !== 'new'} onChange={() => setDraft(true)}><SourceForm key={formNo} disabled={off} onStart={start} /></div>
            {at.view === 'help' && <PostHelp />}
            {at.view === 'list' && <PostList before={flush} href={postUrl} onOpen={(id) => go(postUrl(id))} onNew={() => go(urlOf('postfy'))} onGone={(id) => { if (saver.current?.id === id) { saver.current = null; setPost(null); } }} />}
            {at.view === 'post' && !post && !error && <p className="pf-why" role="status"><Spinner /> 글을 읽는 중</p>}
            {at.view === 'post' && post?.id === at.id && (
              <>
                {save.state === 'conflict' && (
                  <Notice tone="error" title="다른 사람이 먼저 고쳤습니다" action={<Button size="sm" icon={RefreshCw} disabled={busy} onClick={reload}>새로 불러오기</Button>}>
                    먼저 고친 글을 덮어쓰지 않으려고 저장을 멈췄습니다. 새로 불러오면 이 화면에서 고친 내용은 사라지니, 필요한 문장은 먼저 복사해 두세요.
                  </Notice>
                )}
                {save.state === 'held' && <Notice tone="error" title="저장을 멈췄습니다">고객사 실명이 들어 있습니다: {save.where}. 가린 이름으로 바꾸면 저절로 저장됩니다.</Notice>}
                {save.state === 'error' && 'message' in save && <ErrorHelpBox title="글을 저장하지 못했습니다" error={save.message}><Button size="sm" icon={RotateCcw} onClick={() => void flush()}>다시 저장</Button></ErrorHelpBox>}
                <PostPage
                  key={post.id} post={post} names={mine ?? []} fresh={fresh} saved={SAVE_TEXT[save.state] ?? '저장 안 됨'} blocked={off}
                  onNames={(n) => setNames((m) => ({ ...m, [post.id]: n }))} update={(f) => update(post.id, f)} onApprove={approve} onBusy={setBusy} onUploading={setUploading}
                />
              </>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
