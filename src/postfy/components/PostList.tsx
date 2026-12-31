import { useCallback, useEffect, useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Button, ConfirmDialog, EmptyState, Notice, Pagination, Spinner, StatusBadge, TextInput } from '@its-mkt/its-ui';
import { type PostSummary, GROUPS, POST_TYPES, STATUS_NAME } from '../../../shared/post';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import Select from '../../components/Select';
import { Seg } from '../../components/ui';
import { daysLeft } from '../../lib/trashDays';
import { PAGE_SIZE, listPosts, restorePost, trashPost } from '../lib/postApi';

const when = (s: string) => new Date(s).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
/** 이메일 앞부분만 (같은 팀이라 누구인지 알 만큼만) */
export const who = (email: string | null) => (!email || email === 'local' ? '이 PC' : email.split('@')[0]);
const STATUS = [{ value: '', label: '모든 상태' }, ...Object.entries(STATUS_NAME).map(([value, label]) => ({ value, label }))];
const TYPES = [{ value: '', label: '모든 종류' }, ...GROUPS.map((g) => ({ value: g.types.join(','), label: g.name }))];

export default function PostList({ before, href, onOpen, onNew, onGone }: { /** 목록을 읽기 전에 끝낼 일 (남은 저장) */ before: () => Promise<unknown>; href: (id: string) => string; onOpen: (id: string) => void; onNew: () => void; onGone: (id: string) => void }) {
  const [q, setQ] = useState({ q: '', status: '', type: '', page: 0, trash: false });
  const [word, setWord] = useState('');
  const [data, setData] = useState<{ items: PostSummary[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [del, setDel] = useState<PostSummary | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    const t = setTimeout(() => setQ((c) => (c.q === word ? c : { ...c, q: word, page: 0 })), 300);
    return () => clearTimeout(t);
  }, [word]);
  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    before()
      .then(() => listPosts(q, ac.signal))
      .then((d) => {
        if (ac.signal.aborted) return;
        // 마지막 쪽의 글을 모두 지웠으면 앞쪽으로
        if (!d.items.length && d.total && q.page) return setQ((c) => ({ ...c, page: Math.ceil(d.total / PAGE_SIZE) - 1 }));
        setData(d);
        setError('');
        setLoading(false);
      })
      .catch((e: Error) => {
        if (ac.signal.aborted) return;
        setError(e.message);
        setLoading(false);
      });
    return () => ac.abort();
  }, [q, tick, before]);

  const act = async (f: () => Promise<unknown>) => {
    try {
      await f();
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    reload();
  };
  const filtered = !!(q.q || q.status || q.type);
  const set = (v: Partial<typeof q>) => setQ((c) => ({ ...c, ...v, page: 0 }));

  return (
    <section className="panel" aria-busy={loading}>
      <h2 className="panel__title">글 목록 <small>승인된 사용자가 함께 봅니다</small></h2>
      <div className="pf-filter">
        <Seg aria-label="목록 종류" value={q.trash ? 'trash' : 'live'} onChange={(v) => (setData(null), set({ trash: v === 'trash' }))} items={[{ value: 'live', label: '글' }, { value: 'trash', label: '휴지통' }]} />
        <TextInput type="search" aria-label="글 이름으로 찾기" placeholder="글 이름으로 찾기" value={word} maxLength={60} onChange={(e) => setWord(e.target.value)} />
        <Select aria-label="상태" value={q.status} onChange={(status) => set({ status })} options={STATUS} />
        <Select aria-label="글 종류" value={q.type} onChange={(type) => set({ type })} options={TYPES} />
      </div>
      {q.trash && <Notice tone="info" role="note">휴지통의 글은 30일 뒤 자동으로 영구 삭제됩니다. 이미지 서버에 올린 사진과 이미 게시한 글은 지워지지 않습니다.</Notice>}
      {error && <ErrorHelpBox error={error}><Button size="sm" icon={RotateCcw} onClick={reload}>다시 읽기</Button></ErrorHelpBox>}
      {!data ? (
        loading && <p className="pf-why" role="status"><Spinner /> 글 목록을 읽는 중</p>
      ) : !data.items.length ? (
        filtered ? <EmptyState message="찾는 글이 없습니다." description="검색어나 상태·종류를 바꿔 보세요." />
          : q.trash ? <EmptyState message="휴지통이 비어 있습니다." />
            : <EmptyState message="아직 만든 글이 없습니다." description="자료를 붙여넣어 첫 글을 만들어 보세요." action={<Button variant="primary" icon={Plus} onClick={onNew}>새 글</Button>} />
      ) : (
        <ul className="pf-list">
          {data.items.map((p) => {
            const info = (
              <>
                <b>{p.label}</b>
                <small>
                  {POST_TYPES[p.type].name} · {POST_TYPES[p.type].customer && `${p.maskedCustomer ?? '고객사 이름 없음'} · `}{when(p.updatedAt)} {who(p.updatedBy)} · ${p.costUsd.toFixed(2)}
                  {p.deletedAt && ` · ${daysLeft(Date.parse(p.deletedAt))}일 뒤 영구 삭제`}
                </small>
              </>
            );
            return (
              <li key={p.id}>
                {p.deletedAt ? <div>{info}</div> : <a href={href(p.id)} onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); onOpen(p.id); } }}>{info}</a>}
                <StatusBadge size="sm" level={p.status === 'approved' || p.status === 'published' ? 'ok' : 'neutral'}>{STATUS_NAME[p.status]}</StatusBadge>
                {p.deletedAt ? <Button size="sm" icon={RotateCcw} aria-label={`${p.label} 복원`} onClick={() => act(() => restorePost(p.id))}>복원</Button> : <Button size="sm" iconOnly icon={Trash2} aria-label={`${p.label} 휴지통으로`} onClick={() => setDel(p)} />}
              </li>
            );
          })}
        </ul>
      )}
      {!!data && data.total > PAGE_SIZE && <Pagination aria-label="글 목록 페이지" disabled={loading} page={q.page + 1} totalPages={Math.ceil(data.total / PAGE_SIZE)} onChange={(p) => setQ((c) => ({ ...c, page: p - 1 }))} />}
      <ConfirmDialog
        open={!!del} onOpenChange={(o) => !o && setDel(null)} title="휴지통으로 옮길까요?" danger confirmLabel="휴지통으로"
        description={`「${del?.label}」이 모든 사용자의 목록에서 빠집니다. 30일 안에는 휴지통에서 복원할 수 있고, 그 뒤 자동으로 영구 삭제됩니다. 이미 게시한 글과 올린 사진은 그대로 있습니다.`}
        onConfirm={async () => { const id = del!.id; await act(async () => { await trashPost(id); onGone(id); }); }}
      />
    </section>
  );
}
