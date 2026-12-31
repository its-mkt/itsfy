// 녹음을 올리면 뜨는 창 (2026-12-31 사용자) — 받아쓰는 동안 날짜·가릴 이름을 적고 바로 정리한다. 정리한 문서는 페이지(NotePage)로.
// 닫아도 받아쓰기·정리는 이어지고, 새 녹음·문서 목록 위의 알림(WorkBar)으로 다시 연다. 적은 내용은 그때그때 저장되므로 닫을 때 묻지 않는다
import { FileText, Square, WandSparkles } from 'lucide-react';
import { Button, Modal, Notice, Spinner } from '@its-mkt/its-ui';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import { type Note, titleOf } from '../lib/noteDb';
import type { Progress } from '../lib/transcribe';
import Listening, { progressText } from './Listening';
import MakeForm, { makeLabel, whyNot } from './MakeForm';
import { infoOf } from './NotePage';

interface Props {
  note: Note;
  progress: Progress | null;
  /** 정리하는 중이면 지금 하는 일 */
  making: string | null;
  failed: { what: 'listen' | 'doc' | 'review'; message: string } | null;
  off: string;
  onChange: (v: Partial<Note>) => void;
  onMake: () => void;
  onStopListen: () => void;
  onStopMake: () => void;
  /** 받아쓴 글을 보고 고치러 문서 페이지로 */
  onOpen: () => void;
  onClose: () => void;
}

export default function ListenDialog({ note, progress, making, failed, off, onChange, onMake, onStopListen, onStopMake, onOpen, onClose }: Props) {
  const last = note.transcript.trim().split('\n').slice(-2).join('\n');
  const why = whyNot(note, !!progress, off);
  const read = <Button size="sm" icon={FileText} disabled={!note.transcript} onClick={onOpen}>받아쓴 글 보기</Button>;
  return (
    <Modal open onClose={onClose} size="lg" className="pf-dialog nf-dialog" title={titleOf(note)}>
      <p className="pf-why">{infoOf(note)}</p>
      {progress && <Listening p={progress} onStop={onStopListen} />}
      {!progress && failed?.what === 'listen' && <ErrorHelpBox title={note.transcript ? '끝까지 받아쓰지 못했습니다' : '받아쓰지 못했습니다'} error={failed.message} note={note.transcript ? '여기까지 받아쓴 글로도 정리할 수 있습니다.' : '이 창을 닫고 녹음을 다시 올리세요.'} />}
      {!progress && failed?.what !== 'listen' && (note.complete
        ? <Notice tone="ok" title="받아쓰기가 끝났습니다" action={read}>이름·제품명·숫자는 틀릴 수 있습니다. 정리하기 전에 한 번 읽고 고치세요.</Notice>
        : <Notice tone="warn" title="받아쓰기를 멈췄습니다" action={read}>{note.transcript ? '여기까지 받아쓴 글로도 정리할 수 있습니다.' : '이 창을 닫고 녹음을 다시 올리면 처음부터 받아씁니다.'}</Notice>)}
      {progress && last && (
        <div className="nf-last">
          <p>{last}</p>
          {read}
        </div>
      )}
      <MakeForm note={note} listening={!!progress} error={failed?.what === 'doc' ? failed.message : ''} onChange={onChange} />
      <div className="actions pf-end">
        {making ? <span className="pf-why" role="status"><Spinner label={null} /> {making}</span> : why && <span className="pf-why">{why}</span>}
        <Button onClick={onClose}>{progress || making ? '닫고 다른 일 하기' : '닫기'}</Button>
        {making ? <Button icon={Square} onClick={onStopMake}>정리 멈추기</Button>
          : <Button variant="primary" icon={WandSparkles} disabled={!!why} onClick={onMake}>{makeLabel(note.kind)}</Button>}
      </div>
    </Modal>
  );
}

/** 창을 닫아 둔 동안 새 녹음·문서 목록 위에 보이는 알림 */
export function WorkBar({ note, progress, making, failed, onShow, onOpen }: Pick<Props, 'note' | 'progress' | 'making' | 'failed'> & { onShow: () => void; onOpen: () => void }) {
  const name = `「${titleOf(note)}」`;
  if (!progress && !making && (note.doc || note.report)) return <Notice tone="ok" title="문서로 정리했습니다" action={<Button size="sm" onClick={onOpen}>문서 보기</Button>}>{name}</Notice>;
  if (progress || making) return <Notice tone="info" title={progress ? progressText(progress) : making} action={<Button size="sm" onClick={onShow}>진행 보기</Button>}>{name}</Notice>;
  if (failed) return <Notice tone="error" title={failed.what === 'listen' ? '받아쓰기가 끊겼습니다' : '문서로 정리하지 못했습니다'} action={<Button size="sm" onClick={onShow}>자세히 보기</Button>}>{name}</Notice>;
  return <Notice tone={note.complete ? 'ok' : 'warn'} title={note.complete ? '받아쓰기가 끝났습니다' : '받아쓰기를 멈췄습니다'} action={<Button size="sm" onClick={onShow}>이어서 정리하기</Button>}>{name}</Notice>;
}
