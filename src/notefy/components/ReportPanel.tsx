import { type RefObject, useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode, Megaphone, Printer, SearchCheck, Square } from 'lucide-react';
import { Button, Notice, Spinner, StatusBadge, showToast } from '@its-mkt/its-ui';
import { type Paper, isCircle, sectionsOf, spokenLines } from '../../../shared/note';
import ErrorHelpBox from '../../components/ErrorHelpBox';
import { Seg } from '../../components/ui';
import { copyRich } from '../../lib/clipboard';
import { download } from '../../lib/util';
import type { Note } from '../lib/noteDb';
import { type ReviewItem, applyChange, stale, textNext, touchesHand } from '../lib/report';
import { circleHtml, circleText } from '../lib/circleOut';
import { safeFolderName } from '../../lib/sharedFolder';
import { noticeOf, printPage, printReport, reportBlocks, reportDocx, reportHtml, reportName, reportText } from '../lib/reportOut';
import CircleEditor from './CircleEditor';
import ReportEditor from './ReportEditor';
import { useTeamSave } from './useTeamSave';
import { CircleView, ReportBasis, ReportView, Spoken, baseless } from './ReportView';

interface Props {
  note: Note;
  report: Paper;
  box: RefObject<HTMLElement | null>;
  /** 검토하는 중 */
  reviewing: string | null;
  failed: string;
  /** 검토할 수 없는 이유 */
  off: string;
  onChange: (v: Partial<Note>) => void;
  onReview: () => void;
  onStop: () => void;
  /** 녹음의 그 자리부터 듣기 (녹음이 열려 있을 때만) */
  onSeek?: (sec: number) => void;
}
const KIND = { fix: '고침', add: '더함', remove: '뺌' } as const;

/** 회의 보고서 — 보기·근거·고치기, 검토, 내보내기 */
export default function ReportPanel({ note, report, box, reviewing, failed, off, onChange, onReview, onStop, onSeek }: Props) {
  const [mode, setMode] = useState<'view' | 'basis' | 'edit'>('view');
  const said = useMemo(() => spokenLines(note.transcript), [note.transcript]);
  const none = baseless(report, said);
  const circle = isCircle(report) ? report : null;
  const task = isCircle(report) ? null : report;
  const name = safeFolderName(reportName(note, report));
  const out = () => reportBlocks(task!, note.members);
  const page = () => new Blob([circleHtml(circle!, note)], { type: 'text/html' });
  const labels = new Map(sectionsOf(report).map((s) => [s.part, s.label]));
  const copy = async (html: string, text: string) => ((await copyRich(html, text)) ? showToast('복사했습니다.') : showToast('복사하지 못했습니다. 글을 직접 선택해 복사하세요.', 'error'));
  const word = async () => {
    try {
      download(await reportDocx(out()), `${name}.docx`);
    } catch (e) {
      showToast(`워드 파일을 만들지 못했습니다: ${e instanceof Error ? e.message : String(e)}`, 'error');
    }
  };

  const team = useTeamSave({ base: name, place: report.kind, shared: note.shared, html: !!circle, make: async () => (circle ? page() : reportDocx(out())), onSaved: (shared) => onChange({ shared }) });

  const review = note.review;
  const open = review?.filter((c) => !c.state) ?? [];
  /** 한 번에 적용할 것 — 직접 고친 곳과 그 뒤에 바뀐 곳은 빼고 하나씩 고르게 한다 */
  const easy = open.filter((c) => !stale(report, c) && !touchesHand(report, c));
  const mark = (ids: string[], state: ReviewItem['state']) => review!.map((c) => (ids.includes(c.id) ? { ...c, state } : c));
  const apply = (list: ReviewItem[]) => {
    let r: Paper = report;
    const done: string[] = [];
    for (const c of list) {
      const next = applyChange(r, c);
      if (next) (r = next), done.push(c.id);
    }
    onChange({ report: r, review: mark(done, 'done') });
    showToast(done.length ? `${done.length}곳을 적용했습니다.` : '검토한 뒤에 바뀐 곳이라 적용하지 못했습니다.', done.length ? undefined : 'error');
  };

  return (
    <section className="panel nf-result" ref={box} aria-labelledby="doc-title">
      <div className="nf-head">
        <h2 id="doc-title" className="panel__title">{circle ? '이너서클 회의록' : '회의 보고서'} <small>{name}</small></h2>
        <Seg aria-label="보고서 보기 방식" value={mode} onChange={setMode} items={[{ value: 'view', label: '보기' }, { value: 'basis', label: '근거' }, { value: 'edit', label: '고치기' }]} />
      </div>
      {report.checks.length > 0 && (
        <Notice tone="warn" role="note" title="받아쓰기가 틀렸을 수 있는 말" action={<Button size="sm" icon={Check} onClick={() => onChange({ report: { ...report, checks: [] } })}>확인함</Button>}>
          <ul className="nf-checks">{report.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </Notice>
      )}
      {none > 0 && mode !== 'edit' && <Notice tone="warn" role="note" action={mode === 'view' && <Button size="sm" onClick={() => setMode('basis')}>근거 보기</Button>}>바탕이 된 발언을 찾지 못한 문장이 {none}개 있습니다. 회의에서 한 말이 맞는지 확인하세요.</Notice>}
      {mode === 'view' ? (circle ? <CircleView circle={circle} note={note} /> : <ReportView report={task!} members={note.members} />)
        : mode === 'basis' ? <ReportBasis report={report} transcript={note.transcript} onSeek={onSeek} />
          : circle ? <CircleEditor circle={circle} onChange={(r) => onChange({ report: r })} /> : <ReportEditor report={task!} onChange={(r) => onChange({ report: r })} />}

      <div className="nf-review" role="group" aria-label="검토">
        <div className="nf-head">
          <h3 className="pf-h3">검토 {review && <small>{open.length ? `남은 제안 ${open.length}개` : review.length ? '모두 확인함' : '고칠 곳을 찾지 못했습니다'}</small>}</h3>
          <div className="actions">
            {reviewing ? <><span className="pf-why" role="status"><Spinner label={null} /> {reviewing}</span><Button size="sm" icon={Square} onClick={onStop}>멈추기</Button></>
              : <Button size="sm" icon={SearchCheck} disabled={!!off} onClick={onReview}>{review ? '다시 검토하기' : '검토하기'}</Button>}
            {easy.length > 1 && !reviewing && <Button size="sm" icon={Check} onClick={() => apply(easy)}>{easy.length}개 모두 적용</Button>}
          </div>
        </div>
        <p className="pf-why">{off && !reviewing ? off : '받아쓴 글과 대조해 오타, 없는 내용, 빠진 내용, 겹친 내용을 찾습니다. 제안은 눌러서 적용할 때만 바뀝니다.'}</p>
        {failed && <ErrorHelpBox title="검토하지 못했습니다" error={failed} retry="「검토하기」를 다시 누릅니다." />}
        {review && review.length > 0 && (
          <ol className="nf-changes">
            {review.map((c) => {
              const late = !c.state && stale(report, c);
              return (
                <li key={c.id} className={c.state ? 'is-done' : undefined}>
                  <div className="nf-changes__top">
                    <b>{labels.get(c.part) ?? '뺀 주제'}</b>
                    <StatusBadge size="sm" level={c.kind === 'remove' ? 'error' : c.kind === 'add' ? 'ok' : 'neutral'}>{KIND[c.kind]}</StatusBadge>
                    {!c.state && touchesHand(report, c) && <StatusBadge size="sm" level="warn">직접 고친 곳</StatusBadge>}
                  </div>
                  {c.was && <p><del>{c.was}</del></p>}
                  {c.kind !== 'remove' && <p><ins>{textNext(c)}</ins></p>}
                  {c.why && <p className="pf-why">{c.why}</p>}
                  {!c.state && <Spoken at={c.at} said={said} onSeek={onSeek} />}
                  <div className="actions pf-end">
                    {c.state ? <span className="pf-why">{c.state === 'done' ? '적용함' : '넘김'}</span> : (
                      <>
                        {late && <span className="pf-why">검토한 뒤에 바뀐 곳이라 적용할 수 없습니다.</span>}
                        <Button size="sm" onClick={() => onChange({ review: mark([c.id], 'skip') })}>넘기기</Button>
                        <Button size="sm" icon={Check} disabled={late} onClick={() => apply([c])}>적용</Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="actions pf-end">
        {task?.kind === 'aitft' && <Button icon={Megaphone} onClick={() => { const n = noticeOf(task, note); void copy(n.html, n.text); }}>공지문 복사</Button>}
        <Button icon={Copy} onClick={() => { if (circle) return void copy(circleHtml(circle, note), circleText(circle, note)); const b = out(); void copy(reportHtml(b), reportText(b)); }}>{circle ? '회의록 복사' : '보고서 복사'}</Button>
        {circle ? (
          <>
            <Button icon={FileCode} onClick={() => download(page(), `${name}.html`)}>HTML 파일 받기</Button>
            {team.button}
            <Button variant="primary" icon={Printer} onClick={() => printPage(circleHtml(circle, note), name)}>PDF로 저장</Button>
          </>
        ) : (
          <>
            <Button icon={Printer} onClick={() => printReport(out(), name)}>PDF로 저장</Button>
            {team.button}
            <Button variant="primary" icon={Download} onClick={word}>워드 파일 받기</Button>
          </>
        )}
      </div>
      {team.below}
    </section>
  );
}
