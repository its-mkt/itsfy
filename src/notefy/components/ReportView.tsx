import { type ReactNode, useState } from 'react';
import { Play } from 'lucide-react';
import { StatusBadge } from '@its-mkt/its-ui';
import { type Circle, type Paper, type Report, type ReportLine, sectionsOf, spokenLines } from '../../../shared/note';
import { circleHtml } from '../lib/circleOut';
import type { Note } from '../lib/noteDb';
import { type RBlock, isText, reportBlocks } from '../lib/reportOut';

/** 보고서 보기 — 복사·워드·인쇄와 같은 줄 목록(reportBlocks)을 그린다 */
export function ReportView({ report, members }: { report: Report; members: string }) {
  const b = reportBlocks(report, members);
  const item = (x: Extract<RBlock, { t: 'entry' }>, k: number) => (
    <li key={k}>{x.head && <b>{x.head}</b>}{x.lines.map((l, i) => <span key={i}>{l}</span>)}</li>
  );
  return (
    <article className="nf-doc nf-report">
      {b.map((x, i) => {
        if (x.t === 'sec') return <h3 key={i}>{x.no}. {x.icon} {x.s}</h3>;
        if (x.t === 'sub') return <h4 key={i}>{x.icon} {x.s}</h4>;
        if (x.t === 'note') return <p key={i} className="nf-doc__info">{x.s}</p>;
        if (x.t === 'entry') {
          if (b[i - 1]?.t === 'entry') return null; // 앞 항목과 한 목록으로 이미 그렸다
          const end = b.findIndex((y, k) => k > i && y.t !== 'entry');
          return <ul key={i}>{b.slice(i, end < 0 ? undefined : end).map((y, k) => y.t === 'entry' && item(y, k))}</ul>;
        }
        return (
          <div className="nf-scroll" key={i} role="region" aria-label="후속 업무 표" tabIndex={0}>
            <table>
              <colgroup>{x.widths.map((w, k) => <col key={k} style={{ width: `${(w / x.widths.reduce((a, y) => a + y, 0)) * 100}%` }} />)}</colgroup>
              <thead><tr>{x.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>
                {x.rows.map((r, k) => (
                  <tr key={k}>{r.map((c, j) => c.span !== 0 && <td key={j} rowSpan={c.span} className={isText(x, j) ? 'is-text' : c.span ? 'is-merged' : undefined}>{c.strong ? <b>{c.s}</b> : c.s}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </article>
  );
}

/** 이너서클 보기 — 받는 HTML 파일을 그대로 보여 준다. 스크립트는 막고, 높이를 재려고 같은 출처만 허용한다 */
export function CircleView({ circle, note }: { circle: Circle; note: Pick<Note, 'date' | 'circle'> }) {
  const [high, setHigh] = useState(600);
  return (
    <iframe
      className="nf-page" title="이너서클 회의록 보기" sandbox="allow-same-origin" srcDoc={circleHtml(circle, note)} style={{ height: high }}
      onLoad={(e) => {
        const main = e.currentTarget.contentDocument?.querySelector('main');
        if (!main) return;
        const fit = () => setHigh(Math.ceil(main.getBoundingClientRect().height) + 2);
        fit();
        new ResizeObserver(fit).observe(main);
      }}
    />
  );
}

const secOf = (t: string) => t.split(':').reduce((a, v) => a * 60 + Number(v), 0);
/** 바탕이 된 발언 — 받아쓴 글에서 그 시각의 말을 그대로 가져온다 (Claude 가 옮겨 적은 말이 아니다) */
export function Spoken({ at, said, onSeek }: { at: string[]; said: Map<string, string>; onSeek?: (sec: number) => void }) {
  const real = at.filter((t) => said.has(t));
  if (!real.length) return null;
  return (
    <ul className="nf-said">
      {real.map((t) => (
        <li key={t}>
          {onSeek ? <button type="button" onClick={() => onSeek(secOf(t))} aria-label={`${t} 부터 듣기`}><Play aria-hidden="true" />{t}</button> : <span className="nf-said__at">{t}</span>}
          <q>{said.get(t)}</q>
        </li>
      ))}
    </ul>
  );
}

/** 바탕이 된 발언이 없는 줄 수 (사람이 적은 줄은 뺀다) */
export function baseless(r: Paper, said: Map<string, string>): number {
  const all: ReportLine[] = sectionsOf(r).flatMap((s) => [...s.entries.flatMap((e) => e.lines), ...(s.tasks ?? [])]);
  return all.filter((l) => l.text.trim() && !l.hand && !l.at.some((t) => said.has(t))).length;
}

/** 근거 보기 — 문장마다 어떤 발언으로 썼는지 */
export function ReportBasis({ report, transcript, onSeek }: { report: Paper; transcript: string; onSeek?: (sec: number) => void }) {
  const said = spokenLines(transcript);
  const row = (l: ReportLine, head: ReactNode) => l.text.trim() && (
    <li key={l.id}>
      <p>{head}{l.text} {l.hand && <StatusBadge size="sm" level="neutral">직접 고침</StatusBadge>}</p>
      {l.at.some((t) => said.has(t)) ? <Spoken at={l.at} said={said} onSeek={onSeek} />
        : !l.hand && <StatusBadge size="sm" level="warn">바탕이 된 발언을 찾지 못함</StatusBadge>}
    </li>
  );
  return (
    <div className="nf-basis">
      {sectionsOf(report).map(({ part, label, entries, tasks }) => {
        const rows = tasks ? tasks.map((t) => row(t, <b>{t.phase} · </b>)) : entries.flatMap((e) => e.lines.map((l) => row(l, e.head && <b>{e.head} · </b>)));
        return rows.some(Boolean) && <section key={part} aria-label={label}><h3 className="pf-h3">{label}</h3><ul>{rows}</ul></section>;
      })}
    </div>
  );
}
