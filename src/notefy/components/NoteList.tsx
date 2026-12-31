import { useCallback, useEffect, useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Button, ConfirmDialog, EmptyState, Notice, Spinner, StatusBadge } from '@its-mkt/its-ui';
import { NOTE_KINDS } from '../../../shared/note';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import { ago, fmtDur } from '../../lib/time';
import { type Note, deleteNote, listNotes, titleOf } from '../lib/noteDb';

const textOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function NoteList({ by, working, making, href, onOpen, onNew, onGone }: { by: string; /** 받아쓰는 중인 문서와 진행 */ working: { id: string; text: string } | null; /** 정리하는 중인 문서 */ making?: string; href: (id: string) => string; onOpen: (id: string) => void; onNew: () => void; onGone: (id: string) => void }) {
  const [items, setItems] = useState<Note[] | null>(null);
  const [error, setError] = useState('');
  const [del, setDel] = useState<Note | null>(null);
  const load = useCallback(() => listNotes(by).then((n) => (setItems(n), setError('')), (e) => setError(`문서 목록을 읽지 못했습니다: ${textOf(e)}`)), [by]);
  useEffect(() => void load(), [load, working?.id, making]);

  return (
    <section className="panel">
      <h2 className="panel__title">문서 목록 <small>이 브라우저에만 저장됩니다</small></h2>
      {error && <ErrorHelpBox error={error}><Button size="sm" icon={RotateCcw} onClick={load}>다시 읽기</Button></ErrorHelpBox>}
      {!items ? !error && <p className="pf-why" role="status"><Spinner /> 문서 목록을 읽는 중</p>
        : !items.length ? <EmptyState message="아직 만든 문서가 없습니다." description="녹음 파일을 올려 첫 문서를 만들어 보세요." action={<Button variant="primary" icon={Plus} onClick={onNew}>새 녹음</Button>} />
          : (
            <>
              <Notice tone="info" role="note">다른 PC나 브라우저에서는 보이지 않고, 브라우저 사용 기록(사이트 데이터)을 지우면 함께 사라집니다. 중요한 문서는 워드 파일로 받아 두세요.</Notice>
              <ul className="pf-list">
                {items.map((n) => (
                  <li key={n.id}>
                    <a href={href(n.id)} onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); onOpen(n.id); } }}>
                      <b>{titleOf(n)}</b>
                      <small>{NOTE_KINDS[n.kind].name} · {n.fileName}{n.seconds > 0 && ` · ${fmtDur(n.seconds * 1000)}`} · {ago(n.updatedAt)}</small>
                    </a>
                    <StatusBadge size="sm" level={n.doc || n.report ? 'ok' : 'neutral'}>{n.id === working?.id ? working.text : n.id === making ? '정리하는 중' : n.doc || n.report ? '정리함' : n.complete ? '받아씀' : '중간에 멈춤'}</StatusBadge>
                    <Button size="sm" iconOnly icon={Trash2} aria-label={`${titleOf(n)} 지우기`} onClick={() => setDel(n)} />
                  </li>
                ))}
              </ul>
            </>
          )}
      <ConfirmDialog
        open={!!del} onOpenChange={(o) => !o && setDel(null)} title="문서를 지울까요?" danger confirmLabel="지우기"
        description={`「${del ? titleOf(del) : ''}」의 받아쓴 글과 정리한 문서를 이 브라우저에서 지웁니다. 되돌릴 수 없습니다. PC에 있는 녹음 파일은 그대로 있습니다.`}
        onConfirm={async () => {
          const { id } = del!;
          onGone(id);
          await deleteNote(id).catch((e) => setError(`문서를 지우지 못했습니다: ${textOf(e)}`));
          await load();
        }}
      />
    </section>
  );
}
