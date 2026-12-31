// 회의 보고서 내보내기 — 화면·복사·워드·인쇄(PDF)를 같은 줄 목록(reportBlocks)에서 만든다. 서식은 마케팅팀이 쓰던 회의 보고서 워드 파일과 같다
import { type Report, type ReportEntry, type Paper, type TaskKind, REPORT_KINDS, isCircle } from '../../../shared/note';
import { circleName } from './circleOut';
import { esc, packDocx } from './docOut';
import type { Note } from './noteDb';
import { FIXED, ownerLabel } from './report';

/** rows: 셋째 칸부터 폭이 다르다. span 0 = 위 칸과 합침 */
export interface Cell { s: string; strong?: boolean; span?: number }
export type RBlock =
  | { t: 'sec'; icon: string; no: number; s: string; page?: boolean }
  | { t: 'sub'; icon: string; s: string }
  | { t: 'note'; s: string }
  | { t: 'entry'; head: string; lines: string[] }
  | { t: 'grid'; head: string[]; widths: number[]; rows: Cell[][] };

const ASK = '[확인 필요]';
/** 새 쪽에서 시작하는 번호 (원래 보고서와 같게) */
const PAGES: Record<TaskKind, number[]> = { keyword: [3, 4], aitft: [3], team: [4] };

export function reportBlocks(r: Report, members = ''): RBlock[] {
  const sec = (no: number, icon: string, s: string): RBlock => ({ t: 'sec', no, icon, s, page: PAGES[r.kind].includes(no) });
  // 고치다 남은 빈 줄은 뺀다
  const entries = (list: ReportEntry[], dash = false): RBlock[] => {
    const out = list.map((e) => ({ head: e.head.trim(), lines: e.lines.map((l) => l.text.trim()).filter(Boolean) })).filter((e) => e.head || e.lines.length);
    return out.length ? out.map((e) => ({ t: 'entry', head: e.head, lines: dash && e.head ? e.lines.map((l) => `- ${l}`) : e.lines })) : [{ t: 'note', s: '해당 사항 없음' }];
  };
  const tasks = r.tasks.filter((t) => t.text.trim()).map((t) => {
    const owner = t.owner.trim();
    return { phase: t.phase, text: t.text.trim(), owner: (r.kind === 'aitft' ? ownerLabel(owner, members) : owner) || ASK, due: t.due.trim() || ASK };
  });
  const byPhase = [...tasks.filter((t) => t.phase === '기획'), ...tasks.filter((t) => t.phase === '실행')];
  let grid: RBlock;
  if (r.kind === 'team') {
    const rows: Cell[][] = [];
    for (const owner of new Set(byPhase.map((t) => t.owner))) {
      const mine = byPhase.filter((t) => t.owner === owner);
      mine.forEach((t, i) => {
        const same = mine.filter((x) => x.phase === t.phase);
        rows.push([
          { s: owner.startsWith('[') ? owner : `[${owner}]`, strong: true, span: i ? 0 : mine.length },
          { s: `[${t.phase}]`, strong: true, span: same[0] === t ? same.length : 0 },
          { s: t.text },
        ]);
      });
    }
    grid = { t: 'grid', head: ['담당 부서', '구분', '세부 업무 내용'], widths: [1500, 950, 6617], rows };
  } else grid = { t: 'grid', head: ['구분', '세부 업무 내용', '담당 부서/담당자', '기한'], widths: [855, 4712, 2000, 1500], rows: byPhase.map((t) => [{ s: t.phase, strong: true }, { s: t.text }, { s: t.owner }, { s: t.due }]) };
  const asks = byPhase.some((t) => t.owner === ASK || (r.kind !== 'team' && t.due === ASK));
  const fixed = r.kind === 'aitft' && byPhase.some((t) => t.owner.includes(FIXED));
  return [
    sec(1, '📅', '회의 개요'), ...entries(r.overview),
    sec(2, '📌', '주요 의사결정 사항 (Key Decisions)'), ...entries(r.decisions),
    sec(3, '🚀', REPORT_KINDS[r.kind].tasks),
    ...(byPhase.length
      ? [
          { t: 'note', s: '(‘기획(Planning)’과 ‘실행(Execution)’을 구분)' } as RBlock,
          ...(fixed ? [{ t: 'note', s: `※ 담당 부서/담당자란에 ${members.split(/\s*[,\n]\s*/).filter(Boolean).join(', ')} 등은 “${FIXED}”으로 표기하였습니다.` } as RBlock] : []),
          ...(asks ? [{ t: 'note', s: `※ 문서에 담당자/기한이 명시되어 있지 않은 항목은 ${ASK}로 표기했습니다.` } as RBlock] : []),
          grid,
        ]
      : [{ t: 'note', s: '해당 사항 없음' } as RBlock]),
    sec(4, '📊', '타임라인별 업무 현황 (Task Status)'),
    { t: 'sub', icon: '🔄', s: '현재 진행 중인 업무 (In-Progress)' }, ...entries(r.doing, true),
    { t: 'sub', icon: '⏭️', s: '향후 예정 업무 (To-Do / Backlog)' }, ...entries(r.next, true),
  ];
}

export const reportName = (n: Pick<Note, 'date'>, r: Paper) => (isCircle(r) ? circleName(n.date, r.title) : `${n.date}-${REPORT_KINDS[r.kind].file}`);
const secText = (b: { no: number; icon: string; s: string }) => `${b.no}. ${b.icon} ${b.s}`;

export const reportText = (b: RBlock[]) =>
  b.map((x) => {
    if (x.t === 'sec') return `\n${secText(x)}`;
    if (x.t === 'sub') return `\n${x.icon} ${x.s}`;
    if (x.t === 'note') return x.s;
    if (x.t === 'entry') return ` • ${[...(x.head ? [x.head] : []), ...x.lines].join('\n   ')}`;
    // 합친 칸은 위 값을 이어 적는다
    const last: string[] = [];
    return [x.head, ...x.rows.map((r) => r.map((c, i) => (last[i] = c.span === 0 ? last[i] : c.s)))].map((r) => r.join('\t')).join('\n');
  }).join('\n').trim();

const BAR = '#215E99';
const ROW = '#DAE9F7';
/** 복사·인쇄용 서식 (인라인 — 워드·팀즈·메일에 붙여도 표 색이 남는다) */
export const reportHtml = (b: RBlock[]) =>
  b.map((x, i) => {
    if (x.t === 'sec') return `<h2 style="margin:24px 0 8px;padding-top:14px;border-top:2px solid #A0A0A0;color:#0F4761;font-size:20px;font-weight:400${x.page ? ';break-before:page' : ''}">${esc(secText(x))}</h2>`;
    if (x.t === 'sub') return `<h3 style="margin:16px 0 6px;font-size:15px">${esc(`${x.icon} ${x.s}`)}</h3>`;
    if (x.t === 'note') return `<p style="margin:4px 0;font-size:13px">${esc(x.s)}</p>`;
    if (x.t === 'entry') return `${b[i - 1]?.t === 'entry' ? '' : '<ul style="margin:6px 0;padding-left:22px">'}<li style="margin:6px 0;break-inside:avoid">${[...(x.head ? [`<b>${esc(x.head)}</b>`] : []), ...x.lines.map(esc)].join('<br>')}</li>${b[i + 1]?.t === 'entry' ? '' : '</ul>'}`;
    const sum = x.widths.reduce((a, w) => a + w, 0);
    const css = 'border:1px solid #000;padding:7px 8px;font-size:13px;vertical-align:middle';
    return `<table style="width:100%;margin-top:8px;border-collapse:collapse;table-layout:fixed"><thead><tr>${x.head.map((h, k) => `<th style="${css};width:${Math.round((x.widths[k] / sum) * 100)}%;background:${BAR};color:#fff;text-align:center">${esc(h)}</th>`).join('')}</tr></thead><tbody>${x.rows
      .map((r, k) => `<tr style="break-inside:avoid">${r.map((c, j) => (c.span === 0 ? '' : `<td${c.span && c.span > 1 ? ` rowspan="${c.span}"` : ''} style="${css};background:${k % 2 && !c.span ? ROW : '#fff'};text-align:${isText(x, j) ? 'left' : 'center'}${c.strong ? ';font-weight:700' : ''}">${esc(c.s)}</td>`)).join('')}</tr>`)
      .join('')}</tbody></table>`;
  }).join('');
/** 왼쪽 맞춤은 「세부 업무 내용」 칸만 */
export const isText = (x: Extract<RBlock, { t: 'grid' }>, col: number) => x.head[col] === '세부 업무 내용';

// ───── 워드 ─────
const run = (s: string, pr = '') => `<w:r>${pr && `<w:rPr>${pr}</w:rPr>`}<w:t xml:space="preserve">${esc(s)}</w:t></w:r>`;
const EMOJI = '<w:rFonts w:ascii="Segoe UI Emoji" w:hAnsi="Segoe UI Emoji" w:eastAsia="Segoe UI Emoji" w:cs="Segoe UI Emoji"/>';
const p = (runs: string, pr = '') => `<w:p>${pr && `<w:pPr>${pr}</w:pPr>`}${runs}</w:p>`;
const TITLE = '<w:b w:val="0"/><w:color w:val="0F4761"/><w:sz w:val="32"/>';

export function reportXml(b: RBlock[]): string {
  return b.map((x, i) => {
    if (x.t === 'sec')
      return p('', `<w:keepNext/>${x.page ? '<w:pageBreakBefore/>' : ''}<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="1" w:color="A0A0A0"/></w:pBdr>`)
        + p(run(`${x.no}. `, TITLE) + run(x.icon, EMOJI + TITLE) + run(` ${x.s}`, TITLE), '<w:pStyle w:val="Heading1"/><w:spacing w:before="280" w:after="80"/>');
    if (x.t === 'sub') return p(run(x.icon, `${EMOJI}<w:sz w:val="24"/>`) + run(` ${x.s}`, '<w:b/><w:sz w:val="24"/>'), '<w:pStyle w:val="Heading2"/><w:spacing w:before="240" w:after="80"/>');
    if (x.t === 'note') return p(run(x.s, '<w:sz w:val="20"/>'), b[i + 1]?.t === 'grid' || b[i + 1]?.t === 'note' ? '<w:keepNext/>' : ''); // 제목·안내와 표가 다른 쪽으로 갈라지지 않게
    if (x.t === 'entry') {
      const all = [...(x.head ? [run(x.head, '<w:b/>')] : []), ...x.lines.map((l) => run(l))];
      return p(all.join('<w:r><w:br/></w:r>'), '<w:pStyle w:val="ListBullet"/><w:keepLines/><w:spacing w:after="140"/>');
    }
    const cell = (s: string, w: number, fill: string, o: { bold?: boolean; white?: boolean; left?: boolean; merge?: string }) =>
      `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.merge ?? ''}<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/><w:vAlign w:val="center"/></w:tcPr>${p(s && run(s, `${o.bold ? '<w:b/>' : ''}${o.white ? '<w:color w:val="FFFFFF"/>' : ''}<w:sz w:val="20"/>`), `<w:spacing w:before="60" w:after="60"/><w:jc w:val="${o.left ? 'left' : 'center'}"/>`)}</w:tc>`;
    const line = (n: string) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`;
    const total = x.widths.reduce((a, w) => a + w, 0);
    return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(line).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${x.widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
      + `<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${x.head.map((h, i) => cell(h, x.widths[i], BAR.slice(1), { bold: true, white: true })).join('')}</w:tr>`
      + x.rows.map((r, k) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((c, i) => cell(c.span === 0 ? '' : c.s, x.widths[i], c.span === undefined && k % 2 ? ROW.slice(1) : 'FFFFFF', { bold: c.strong, left: isText(x, i), merge: c.span === undefined ? '' : c.span ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>' })).join('')}</w:tr>`).join('')
      + `</w:tbl>${p('')}`;
  }).join('');
}
export const reportDocx = (b: RBlock[]) => packDocx(reportXml(b), { top: 1701, side: 1440 });

/** 인쇄 창을 연다 — 「PDF로 저장」을 고르면 파일 이름이 name 이 된다 */
export const printReport = (b: RBlock[], name: string) =>
  printPage(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(name)}</title><style>@page{size:A4;margin:25mm 22mm}body{margin:0;font-family:"맑은 고딕","Malgun Gothic",sans-serif;font-size:14px;line-height:1.6;-webkit-print-color-adjust:exact;print-color-adjust:exact;word-break:keep-all;overflow-wrap:anywhere}</style></head><body>${reportHtml(b)}</body></html>`, name);
export function printPage(html: string, name: string) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  f.srcdoc = html;
  f.onload = () => {
    const w = f.contentWindow!;
    const old = document.title;
    document.title = name; // 크롬은 바깥 창 제목을 파일 이름으로 쓴다
    const end = () => ((document.title = old), setTimeout(() => f.remove(), 500));
    w.addEventListener('afterprint', end, { once: true });
    w.focus();
    w.print();
  };
  document.body.append(f);
}

// ───── AI TFT 팀즈 공지문 ─────
export function noticeOf(r: Report, n: Pick<Note, 'date' | 'people' | 'link'>): { text: string; html: string } {
  const [, m, d] = n.date.split('-').map(Number);
  const items = (list: ReportEntry[]) => list.flatMap((e) => {
    const [first, ...rest] = e.lines.map((l) => l.text.trim()).filter(Boolean);
    return first ? [` • ${e.head ? `${e.head}: ` : ''}${first}`, ...rest.map((l) => `   * ${l}`)] : [];
  });
  const decided = items(r.decisions);
  const link = /^https:\/\/\S+$/.test(n.link.trim()) ? n.link.trim() : '';
  const LABEL = 'ITS_AI_TFT_회의 보고';
  const head = [
    `전사 AI 리터러시 강화 및 업무 혁신 TFT 회의(${m}.${d}) 요약본 공유드립니다.`, `참석자: ${n.people.trim() || ASK}`, '',
    '1. 📅 회의 개요', ...items(r.overview), '',
    ...(decided.length ? ['2. 📌 주요 의사결정 사항 (Key Decisions)', ...decided, ''] : []),
    '전체 회의 요약 내용은 하단 링크 ITS_AI_TFT 회의 폴더에 정리 되어 있으니 참고 부탁드리겠습니다.', '',
  ];
  const html = (s: string) => (s ? esc(s).replace(/^ +/, (sp) => '&nbsp;'.repeat(sp.length)) : '&nbsp;');
  return {
    text: [...head, link ? `${LABEL}: ${link}` : `${LABEL}(링크)`, '', '감사합니다.'].join('\n'),
    html: [...head.map(html), link ? `<a href="${esc(link)}">${LABEL}</a>` : `${LABEL}(링크)`, '&nbsp;', '감사합니다.'].map((l) => `<div>${l}</div>`).join(''),
  };
}
