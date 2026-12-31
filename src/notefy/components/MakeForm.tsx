// 「정리」 설정 — 받아쓰는 창(ListenDialog)과 문서 페이지(NotePage)가 같이 쓴다
import { useMemo } from 'react';
import { Field, TextInput } from '@its-mkt/its-ui';
import { HINT_MAX, NOTE_KINDS, type NoteKind, isReportKind } from '../../../shared/note';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import { hiddenNames } from '../lib/makeDoc';
import { maskTexts } from '../lib/mask';
import { type CircleInfo, type Note, rememberCircle, rememberTft } from '../lib/noteDb';
import { KindSelect } from './NewNote';

/** 정리 단추 이름 */
export const makeLabel = (k: NoteKind) => (k === 'circle' ? '이너서클 회의록으로 정리' : isReportKind(k) ? '회의 보고서로 정리' : '문서로 정리');
export const tooShort = (n: Note) => n.transcript.trim().length < 20;
/** 지금 정리할 수 없는 이유 (없으면 빈 글자) */
export const whyNot = (n: Note, listening: boolean, off: string) => (listening ? '받아쓰기가 끝나면 정리할 수 있습니다.' : tooShort(n) ? '받아쓴 글이 20자 이상 있어야 합니다.' : off);

export default function MakeForm({ note, listening, error, onChange }: { note: Note; listening: boolean; error?: string; onChange: (v: Partial<Note>) => void }) {
  const hidden = useMemo(() => {
    if (listening) return { name: 0, contact: 0 };
    const { texts } = maskTexts([note.transcript], hiddenNames(note));
    return { name: texts[0].match(/\{\{이름\d+\}\}/g)?.length ?? 0, contact: texts[0].match(/\{\{연락처\d+\}\}/g)?.length ?? 0 };
  }, [note.transcript, note.names, note.members, note.people, note.circle, listening]); // eslint-disable-line react-hooks/exhaustive-deps
  /** AI TFT 칸은 다음 회의에서도 쓰게 기억한다 */
  const tft = (v: Partial<Pick<Note, 'members' | 'people' | 'link'>>) => {
    onChange(v);
    rememberTft({ ...note, ...v });
  };
  const circle = (v: Partial<CircleInfo>) => {
    const next = { ...note.circle, ...v };
    onChange({ circle: next });
    rememberCircle(note.by, next);
  };
  return (
    <>
      <div className="pf-cols">
        <Field label="녹음 종류" hint={NOTE_KINDS[note.kind].hint}><KindSelect value={note.kind} onChange={(kind) => onChange({ kind })} /></Field>
        {isReportKind(note.kind) && (
          <Field label="회의 날짜" hint="파일 이름과 공지문에 씁니다. 녹음 파일의 날짜로 채워 둡니다.">
            <TextInput type="date" value={note.date} onChange={(e) => e.target.value && onChange({ date: e.target.value })} />
          </Field>
        )}
        {note.kind === 'circle' && (
          <>
            <Field label="강연자" hint="회의록 머리에 적습니다. 여기 적은 이름도 가려서 보냅니다.">
              <TextInput value={note.circle.lecturer} placeholder="예: 홍길동 교수" onChange={(e) => circle({ lecturer: e.target.value })} />
            </Field>
            <Field label="참석자" hint="쉼표로 나눠 적습니다. 다음에도 쓰게 이 브라우저가 기억합니다.">
              <TextInput value={note.circle.people} placeholder="예: 홍길동 대리, 김가나 과장" onChange={(e) => circle({ people: e.target.value })} />
            </Field>
            <Field label="불참자" hint="괄호에 사유를 적습니다.">
              <TextInput value={note.circle.absent} placeholder="예: 이다라 대리 (외근)" onChange={(e) => circle({ absent: e.target.value })} />
            </Field>
            <Field label="작성자">
              <TextInput value={note.circle.author} placeholder="예: 홍길동 대리" onChange={(e) => circle({ author: e.target.value })} />
            </Field>
          </>
        )}
        {note.kind === 'aitft' && (
          <>
            <Field label="AI TFT 고정 구성원" hint="쉼표로 나눠 적습니다. 담당 칸에는 「AI TFT 고정 구성원」으로 묶어 나옵니다.">
              <TextInput value={note.members} placeholder="예: 홍길동 팀장, 마케팅팀" onChange={(e) => tft({ members: e.target.value })} />
            </Field>
            <Field label="참석자" hint="공지문에 적습니다.">
              <TextInput value={note.people} placeholder="예: 임원, 홍길동 팀장, 마케팅팀" onChange={(e) => tft({ people: e.target.value })} />
            </Field>
            <Field label="회의 폴더 주소" hint="공지문 끝에 링크로 넣습니다. https:// 로 시작하는 주소만 됩니다.">
              <TextInput type="url" value={note.link} placeholder="https://" onChange={(e) => tft({ link: e.target.value })} />
            </Field>
          </>
        )}
        <Field label="가릴 이름" hint="쉼표로 나눠 적습니다. Claude 에게는 가려서 보내고, 문서에는 원래 이름으로 나옵니다. 전화번호·이메일은 저절로 가립니다.">
          <TextInput value={note.names} placeholder="예: 홍길동, 가나다상사" onChange={(e) => onChange({ names: e.target.value })} />
        </Field>
        <Field label="바라는 점" hint="선택 사항입니다.">
          <TextInput value={note.hint} maxLength={HINT_MAX} placeholder="예: 견적 이야기를 자세히 정리해 주세요" onChange={(e) => onChange({ hint: e.target.value })} />
        </Field>
      </div>
      {!listening && !tooShort(note) && <p className="pf-why" role="status">받아쓴 글에서 이름 {hidden.name}곳, 연락처 {hidden.contact}곳을 가려서 보냅니다.</p>}
      {error && <ErrorHelpBox title="문서로 정리하지 못했습니다" error={error} retry="아래 단추를 다시 누릅니다." />}
    </>
  );
}
