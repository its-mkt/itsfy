import { useEffect, useRef, useState } from 'react';
import { Copy, Download, Plus, RefreshCw, Replace, Square, WandSparkles } from 'lucide-react';
import { Button, ConfirmDialog, Notice, Spinner, TextInput, Textarea, showToast } from '@its-mkt/its-ui';
import { NOTE_KINDS } from '../../../shared/note';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import { Seg } from '../../components/ui';
import { copyRich, copyText } from '../../lib/clipboard';
import { safeFolderName } from '../../lib/sharedFolder';
import { fmtDur } from '../../lib/time';
import { download } from '../../lib/util';
import { blocks, toDocx, toHtml, toText } from '../lib/docOut';
import { type Note, titleOf } from '../lib/noteDb';
import type { Progress } from '../lib/transcribe';
import { useShell } from '../../lib/toolShell';
import DocEditor from './DocEditor';
import DocView from './DocView';
import Listening from './Listening';
import MakeForm, { makeLabel, tooShort, whyNot } from './MakeForm';
import ReportPanel from './ReportPanel';
import { useTeamSave } from './useTeamSave';

interface Props {
  note: Note;
  /** 이번에 올린 녹음 (새로고침하면 없다) */
  sound?: string;
  progress: Progress | null;
  making: { what: 'doc' | 'review'; status: string } | null;
  failed: { what: 'listen' | 'doc' | 'review'; message: string } | null;
  /** 정리할 수 없는 이유 */
  off: string;
  onChange: (v: Partial<Note>) => void;
  onMake: () => void;
  onReview: () => void;
  onStopListen: () => void;
  onStopMake: () => void;
  onNew: () => void;
}

export const infoOf = (n: Note) =>
  `${NOTE_KINDS[n.kind].name} · ${n.fileName}${n.seconds ? ` (${fmtDur(n.seconds * 1000)})` : ''} · ${new Date(n.createdAt).toLocaleDateString('ko-KR')} 정리`;

export default function NotePage({ note, sound, progress, making, failed, off, onChange, onMake, onReview, onStopListen, onStopMake, onNew }: Props) {
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [again, setAgain] = useState(false);
  const script = useRef<HTMLTextAreaElement>(null);
  const docRef = useRef<HTMLElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const wasMaking = useRef(false);
  /** 새로 정리할 때마다 보고서를 「보기」부터 */
  const [round, setRound] = useState(0);

  // 다른 도구로 가면 녹음 재생을 멈춘다 — 숨은 화면이라 끌 곳이 없다
  const { at } = useShell();
  useEffect(() => {
    if (at !== 'notefy') audio.current?.pause();
  }, [at]);

  // 받아쓰는 동안 새 줄이 보이게
  useEffect(() => {
    if (progress && script.current) script.current.scrollTop = script.current.scrollHeight;
  }, [note.transcript, progress]);
  // 정리가 끝나면 문서로
  useEffect(() => {
    if (wasMaking.current && !making && (note.doc || note.report) && !failed) (setMode('view'), setRound((n) => n + 1), docRef.current?.scrollIntoView({ block: 'start' }));
    wasMaking.current = making?.what === 'doc';
  }, [making?.what]); // eslint-disable-line react-hooks/exhaustive-deps

  const hits = from ? note.transcript.split(from).length - 1 : 0;
  const swap = () => {
    onChange({ transcript: note.transcript.split(from).join(to) });
    showToast(`${hits}곳을 바꿨습니다.`);
    setFrom('');
    setTo('');
  };
  const out = () => blocks(note.doc!, infoOf(note));
  const copied = (ok: boolean) => ok ? showToast('복사했습니다.') : showToast('복사하지 못했습니다. 글을 직접 선택해 복사하세요.', 'error');
  const base = safeFolderName(titleOf(note)) || '문서';
  const team = useTeamSave({ base, shared: note.shared, make: () => toDocx(out()), onSaved: (shared) => onChange({ shared }) });
  const word = async () => {
    try {
      download(await toDocx(out()), `${base}.docx`);
    } catch (e) {
      showToast(`워드 파일을 만들지 못했습니다: ${e instanceof Error ? e.message : String(e)}`, 'error');
    }
  };
  const seek = (sec: number) => {
    const a = audio.current;
    if (!a) return;
    a.currentTime = sec;
    void a.play().catch(() => showToast('녹음을 재생하지 못했습니다. 위쪽 재생 단추를 누르세요.', 'error'));
  };
  const made = !!(note.doc || note.report);
  const what = makeLabel(note.kind);
  const short = tooShort(note);
  const why = whyNot(note, !!progress, off);

  return (
    <>
      <section className="panel" aria-label="녹음">
        <h2 className="panel__title">{titleOf(note)}</h2>
        <p className="pf-why">{infoOf(note)}{note.costUsd > 0 && ` · $${note.costUsd.toFixed(2)}`}</p>
        {sound && <audio ref={audio} className="nf-audio" controls src={sound} aria-label="녹음 듣기" />}
        {progress && <Listening p={progress} onStop={onStopListen} />}
        {failed?.what === 'listen' && <ErrorHelpBox title={note.transcript ? '끝까지 받아쓰지 못했습니다' : '받아쓰지 못했습니다'} error={failed.message} note={note.transcript ? '여기까지 받아쓴 글로도 정리할 수 있습니다.' : undefined}><Button size="sm" icon={Plus} onClick={onNew}>녹음 다시 올리기</Button></ErrorHelpBox>}
        {!progress && !note.complete && failed?.what !== 'listen' && (
          <Notice tone="warn" title="받아쓰기가 끝나기 전에 멈췄습니다" action={<Button size="sm" icon={Plus} onClick={onNew}>녹음 다시 올리기</Button>}>
            {note.transcript ? '여기까지 받아쓴 글로도 정리할 수 있습니다. 전체가 필요하면 녹음을 다시 올리세요.' : '녹음을 다시 올리면 처음부터 받아씁니다.'}
          </Notice>
        )}
      </section>

      {note.report && (
        <ReportPanel
          key={round} note={note} report={note.report} box={docRef} onChange={onChange} onReview={onReview} onStop={onStopMake} onSeek={sound ? seek : undefined}
          reviewing={making?.what === 'review' ? making.status : null} failed={failed?.what === 'review' ? failed.message : ''} off={making?.what === 'doc' ? '다시 정리하는 중입니다.' : why}
        />
      )}
      {note.doc && (
        <section className="panel nf-result" ref={docRef} aria-labelledby="doc-title">
          <div className="nf-head">
            <h2 id="doc-title" className="panel__title">정리한 문서</h2>
            <Seg aria-label="문서 보기 방식" value={mode} onChange={setMode} items={[{ value: 'view', label: '보기' }, { value: 'edit', label: '고치기' }]} />
          </div>
          {mode === 'view' ? <DocView doc={note.doc} info={infoOf(note)} /> : <DocEditor doc={note.doc} onChange={(doc) => onChange({ doc })} />}
          <div className="actions pf-end">
            <Button icon={Copy} onClick={async () => { const b = out(); copied(await copyRich(toHtml(b), toText(b))); }}>문서 복사</Button>
            {team.button}
            <Button variant="primary" icon={Download} onClick={word}>워드 파일 받기</Button>
          </div>
          {team.below}
        </section>
      )}

      <section className="panel" aria-labelledby="script-title">
        <div className="nf-head">
          <h2 id="script-title" className="panel__title">받아쓴 글</h2>
          <Button size="sm" icon={Copy} disabled={!note.transcript} onClick={async () => copied(await copyText(note.transcript))}>복사</Button>
        </div>
        {!progress && !short && <p className="pf-why">음성 인식은 이름·제품명·숫자를 틀릴 수 있습니다. 정리하기 전에 한 번 읽고 고치세요.</p>}
        <Textarea ref={script} className="nf-script" aria-label="받아쓴 글" value={note.transcript} readOnly={!!progress} rows={6} placeholder={progress ? '받아쓴 글이 여기에 나타납니다.' : ''} onChange={(e) => onChange({ transcript: e.target.value })} />
        {!progress && !short && (
          <form className="nf-swap" onSubmit={(e) => (e.preventDefault(), hits > 0 && swap())}>
            <TextInput aria-label="찾을 말" placeholder="잘못 받아쓴 말" value={from} onChange={(e) => setFrom(e.target.value)} />
            <TextInput aria-label="바꿀 말" placeholder="바꿀 말" value={to} onChange={(e) => setTo(e.target.value)} />
            <Button type="submit" icon={Replace} disabled={!hits}>{from ? `${hits}곳 바꾸기` : '모두 바꾸기'}</Button>
          </form>
        )}
      </section>

      <section className="panel" aria-labelledby="make-title">
        <h2 id="make-title" className="panel__title">{what}</h2>
        <MakeForm note={note} listening={!!progress} error={failed?.what === 'doc' ? failed.message : ''} onChange={onChange} />
        <div className="actions pf-end">
          {making?.what === 'doc' ? (
            <>
              <span className="pf-why" role="status"><Spinner label={null} /> {making.status}</span>
              <Button icon={Square} onClick={onStopMake}>멈추기</Button>
            </>
          ) : (
            <>
              {why && <span className="pf-why">{why}</span>}
              <Button variant={made ? 'default' : 'primary'} icon={made ? RefreshCw : WandSparkles} disabled={!!why || !!making} onClick={() => (made ? setAgain(true) : onMake())}>{made ? '다시 정리' : what}</Button>
            </>
          )}
        </div>
      </section>
      <ConfirmDialog
        open={again} onOpenChange={setAgain} title="문서를 다시 정리할까요?" confirmLabel="다시 정리"
        description="지금 문서가 새로 정리한 내용으로 바뀝니다. 직접 고친 내용이 있으면 먼저 복사하거나 워드 파일로 받아 두세요."
        onConfirm={() => onMake()}
      />
    </>
  );
}
