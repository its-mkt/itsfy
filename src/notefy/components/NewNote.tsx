import { type DragEvent, useRef, useState } from 'react';
import { FileAudio } from 'lucide-react';
import { Notice } from '@its-mkt/its-ui';
import { type NoteKind, NOTE_KINDS, isNoteKind, isReportKind } from '../../../shared/note';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import Select from '../../components/Select';
import { readLocal, writeLocal } from '../../lib/util';
import { ACCEPT } from '../lib/transcribe';

const kinds = (report: boolean) => (Object.keys(NOTE_KINDS) as NoteKind[]).filter((k) => isReportKind(k) === report).map((value) => ({ value, label: NOTE_KINDS[value].name }));
const KINDS = [{ group: '회의 보고서', options: kinds(true) }, { group: '자유 양식', options: kinds(false) }];
export const KindSelect = ({ value, onChange }: { value: NoteKind; onChange: (k: NoteKind) => void }) => <Select aria-label="녹음 종류" className="nf-kind" value={value} onChange={onChange} options={KINDS} />;
const LAST = 'notefy-kind';

/** ① 녹음 파일 올리기 — 고르면 바로 받아쓰기를 시작한다 */
export default function NewNote({ busy, onStart }: { /** 다른 녹음을 받아쓰는 중 */ busy: boolean; onStart: (f: File, k: NoteKind) => void }) {
  const [kind, setKind] = useState<NoteKind>(() => { const k = readLocal<unknown>(LAST, 'keyword'); return isNoteKind(k) ? k : 'keyword'; });
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (!f || busy) return;
    if (files.length > 1) return setError('파일을 여러 개 놓았습니다. 한 번에 하나씩 올리세요.');
    if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|m4a|wav|ogg|webm|flac|aac|mp4)$/i.test(f.name)) return setError('소리 파일이 아닙니다. mp3·m4a·wav 같은 녹음 파일을 고르세요.');
    setError('');
    writeLocal(LAST, kind);
    onStart(f, kind);
  };
  const dnd = {
    onDragOver: (e: DragEvent) => (e.preventDefault(), (e.dataTransfer.dropEffect = busy ? 'none' : 'copy'), setOver(!busy)),
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => (e.preventDefault(), setOver(false), pick(e.dataTransfer.files)),
  };
  const open = () => !busy && input.current?.click();

  return (
    <section className="panel" aria-labelledby="new-title">
      <h2 id="new-title" className="panel__title">녹음 올리기</h2>
      <KindSelect value={kind} onChange={setKind} />
      <p className="pf-why">{NOTE_KINDS[kind].hint}</p>
      <div
        className={`drop${over ? ' is-over' : ''}`} role="button" tabIndex={busy ? -1 : 0} aria-disabled={busy} aria-label="녹음 파일 고르기" {...dnd}
        onClick={open} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open())}
      >
        <FileAudio className="drop__icon" aria-hidden="true" />
        <p className="drop__msg">{busy ? '받아쓰기가 끝나면 새 파일을 올릴 수 있습니다' : '녹음 파일을 여기에 끌어다 놓으세요'}</p>
        {!busy && <p className="drop__sub">또는 파일 선택</p>}
        <p className="drop__hint">mp3·m4a·wav 등, 최대 2시간. 녹음 파일은 서버에 올리지 않고 이 브라우저 안에서 받아씁니다.</p>
      </div>
      <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => (pick(e.target.files), (e.target.value = ''))} />
      {error && <ErrorHelpBox error={error} />}
      <Notice tone="info" role="note">처음 한 번은 음성 모델(약 540MB)을 내려받아 몇 분 걸릴 수 있습니다. 상대방에게 녹음 동의를 받은 파일만 올리세요.</Notice>
    </section>
  );
}
