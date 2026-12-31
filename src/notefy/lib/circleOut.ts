// 이너서클 회의록 내보내기 — 화면 보기·HTML 파일·인쇄(PDF)·복사가 모두 circleHtml 하나를 쓴다. 모양은 지금까지 쓰던 이너서클 회의록과 같다
import type { Circle, ReportEntry } from '../../../shared/note';
import { esc } from './docOut';
import type { CircleInfo, Note } from './noteDb';

const people = (s: string) => s.split(/\s*[,\n]\s*/).map((x) => x.trim()).filter(Boolean);
const lines = (e: ReportEntry) => e.lines.map((l) => l.text.trim()).filter(Boolean);
const dayText = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return `${y}. ${m}. ${d} (${'일월화수목금토'[new Date(y, m - 1, d).getDay()]})`;
};
export const circleNo = (date: string) => `ITS-${date.slice(0, 4)}-${date.slice(5, 7)}${date.slice(8, 10)}`;
export const circleName = (date: string, title: string) => `ITS 이너서클 회의록(${date.slice(2).replace(/-/g, '')}) - ${title.trim() || '제목 없음'}`;

const CSS = `
*{box-sizing:border-box}
body{margin:0;background:#fff;color:#1e293b;font-family:Pretendard,"맑은 고딕","Malgun Gothic",sans-serif;font-size:14px;line-height:1.65;word-break:keep-all;overflow-wrap:anywhere;-webkit-print-color-adjust:exact;print-color-adjust:exact}
main{max-width:896px;margin:0 auto;padding:24px}
h1,h2,p,ul{margin:0}
.top{display:flex;justify-content:space-between;align-items:center;gap:8px;color:#94a3b8;font-size:12px}
.tag{padding:2px 10px;border-radius:99px;background:#eef2ff;color:#4338ca;font-size:11px;font-weight:700;letter-spacing:.05em}
h1{margin-top:8px;color:#020617;font-size:22px;line-height:1.35}
.sub{margin-top:4px;color:#64748b}
.meta{display:grid;gap:12px;margin:20px 0 0;padding:14px;border:1px solid #f1f5f9;border-radius:12px;background:#f8fafc}
.meta dt{color:#94a3b8;font-size:11px;font-weight:700}
.meta dd{margin:2px 0 0;font-weight:600}
.meta .by{color:#4338ca}
.who{display:flex;flex-wrap:wrap;gap:6px}
.who span{padding:2px 10px;border-radius:6px;background:#e2e8f0;font-size:12px;font-weight:500}
.who .no{border:1px solid #ffe4e6;background:#fff1f2;color:#e11d48}
hr{margin:14px 0 0;border:0;border-top:1px solid #e2e8f0}
section{margin-top:32px}
h2{display:flex;align-items:center;gap:8px;color:#020617;font-size:17px;break-after:avoid}
h2 i{flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#4f46e5;color:#fff;font-size:12px;font-style:normal}
section>*+*{margin-top:10px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:10px}
.card{padding:12px 14px;border:1px solid #e0e7ff;border-radius:10px;background:#f8f9ff;font-size:13px;break-inside:avoid}
.card b{display:block;margin-bottom:2px;color:#4338ca}
.card:nth-child(4n+2){border-color:#d1fae5;background:#f5fdf9}.card:nth-child(4n+2) b{color:#047857}
.card:nth-child(4n+3){border-color:#fef3c7;background:#fffdf5}.card:nth-child(4n+3) b{color:#92400e}
.card:nth-child(4n+4){border-color:#ffe4e6;background:#fff8f9}.card:nth-child(4n+4) b{color:#be123c}
table{width:100%;border-collapse:collapse;border:1px solid #e2e8f0;font-size:13px}
th,td{padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top}
th{background:#f8fafc;color:#475569}
td:first-child{width:27%;color:#3730a3;font-weight:700}
tr{break-inside:avoid}
.note{padding:10px;border:1px solid #f1f5f9;border-radius:8px;background:#f8fafc;color:#475569;font-size:13px;break-inside:avoid}
.end{padding:16px;border-radius:12px;background:#0f172a;color:#e2e8f0;break-inside:avoid}
.end b{color:#a5b4fc;font-size:13px}
.end p+p{color:#c7d2fe}
footer{display:flex;justify-content:space-between;gap:8px;margin-top:20px;padding-top:12px;border-top:1px solid #e2e8f0;color:#64748b;font-size:12px}
@media print{@page{size:A4;margin:10mm}main{max-width:none;padding:0}body{font-size:12.5px}section{margin-top:24px}.cards{grid-template-columns:1fr}}`;

/** 같은 모양끼리 이어진 것을 한 묶음으로 */
function groups(list: ReportEntry[]): ReportEntry[][] {
  const out: ReportEntry[][] = [];
  for (const e of list) {
    if (!e.head.trim() && !lines(e).length) continue; // 고치다 남은 빈 묶음
    const last = out[out.length - 1];
    if (last && last[0].role === e.role) last.push(e);
    else out.push([e]);
  }
  return out;
}

function body(c: Circle, date: string, i: CircleInfo): string {
  const [on, off] = [people(i.people), people(i.absent)];
  const block = (g: ReportEntry[], cols: string[]) => {
    const role = g[0].role ?? 'text';
    if (role === 'card') return `<div class="cards">${g.map((e) => `<div class="card">${e.head.trim() && `<b>${esc(e.head)}</b>`}${lines(e).map((l) => `<p>${esc(l)}</p>`).join('')}</div>`).join('')}</div>`;
    if (role === 'row') return `<table>${cols.some((x) => x.trim()) ? `<thead><tr><th>${esc(cols[0] ?? '')}</th><th>${esc(cols[1] ?? '')}</th></tr></thead>` : ''}<tbody>${g.map((e) => `<tr><td>${esc(e.head)}</td><td>${lines(e).map(esc).join('<br>')}</td></tr>`).join('')}</tbody></table>`;
    if (role === 'note') return g.map((e) => `<p class="note">※ <b>핵심 시사점 :</b> ${lines(e).map(esc).join('<br>')}</p>`).join('');
    return g.map((e) => `${e.head.trim() && `<p><b>${esc(e.head)}</b></p>`}${lines(e).map((l) => `<p>${esc(l)}</p>`).join('')}`).join('');
  };
  const topics = c.topics.map((t) => ({ ...t, g: groups(t.entries) })).filter((t) => t.head.trim() || t.g.length);
  const closing = c.closing.flatMap(lines);
  return `<main><div class="top"><span class="tag">REPORT</span><span>관리번호 : ${circleNo(date)}</span></div>
<h1>ITS 이너서클 회의록 : ${esc(c.title)}</h1>${c.sub.trim() && `<p class="sub">${esc(c.sub)}</p>`}<hr>
<dl class="meta"><div><dt>일시</dt><dd>${dayText(date)}</dd></div><div><dt>강연</dt><dd class="by">${esc(i.lecturer.trim() || '[확인 필요]')}</dd></div>
<div><dt>참석자 (총 ${on.length}명 참석${off.length ? ` / ${off.length}명 불참` : ''})</dt><dd class="who">${on.map((p) => `<span>${esc(p)}</span>`).join(' ') || '[확인 필요]'}${off.map((p) => ` <span class="no">${esc(p)}</span>`).join('')}</dd></div></dl>
${topics.map((t, k) => `<section><h2><i>${k + 1}</i> ${esc(t.head)}</h2>${t.g.map((g) => block(g, t.cols)).join('')}</section>`).join('\n')}
${closing.length ? `<section class="end"><b>[결론 및 향후 다짐]</b>${closing.map((l) => `<p>${esc(l)}</p>`).join('')}</section>` : ''}
<footer><span>작성자 : ${esc(i.author.trim() || '[확인 필요]')}</span><span>ITS 이너서클 회의록</span></footer></main>`;
}

export const circleHtml = (c: Circle, n: Pick<Note, 'date' | 'circle'>) =>
  `<!doctype html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(circleName(n.date, c.title))}</title><style>${CSS}</style></head><body>${body(c, n.date, n.circle)}</body></html>`;

export function circleText(c: Circle, n: Pick<Note, 'date' | 'circle'>): string {
  const i = n.circle;
  const off = people(i.absent);
  const entry = (e: ReportEntry) => {
    const l = lines(e);
    if (e.role === 'note') return `※ 핵심 시사점 : ${l.join(' ')}`;
    if (e.role === 'row') return `- ${e.head} : ${l.join(' ')}`;
    return e.role === 'card' ? `- ${[e.head, ...l].filter(Boolean).join('\n  ')}` : [e.head, ...l].filter(Boolean).join('\n');
  };
  return [
    `ITS 이너서클 회의록 : ${c.title}`, c.sub, `관리번호 : ${circleNo(n.date)}`, `일시 : ${dayText(n.date)}`, `강연 : ${i.lecturer.trim() || '[확인 필요]'}`,
    `참석자 : ${people(i.people).join(', ') || '[확인 필요]'}`, ...(off.length ? [`불참 : ${off.join(', ')}`] : []),
    ...c.topics.map((t, k) => `\n${k + 1}. ${t.head}\n${groups(t.entries).flat().map(entry).join('\n')}`),
    ...(c.closing.flatMap(lines).length ? [`\n[결론 및 향후 다짐]\n${c.closing.flatMap(lines).join('\n')}`] : []), `\n작성자 : ${i.author.trim() || '[확인 필요]'}`,
  ].filter((s) => s !== '').join('\n');
}
