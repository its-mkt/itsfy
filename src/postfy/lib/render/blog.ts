// 글 → 네이버 블로그 붙여넣기용 (docs/postfy-plan.md 10-2) — p·strong·table·a·br·hr 와 고칠 때 붙인 서식(b·i·u·s·span)만 쓴다. 하단 고정 양식은 사람이 기존 글에서 복사
import { type Post, type Section, FIXED_TAGS, POST_TYPES, productOf } from '../../../../shared/post';
import { unstyle } from '../../../../shared/richText';
import { filled } from '../../../../shared/postCheck';
import { type Mark, noMark } from '../inline';
import { clientRows } from './itket';
import { INQUIRY, SUPPORT, esc, escBr, safeUrl } from './style';

export const hashtagLine = (tags: string[]) => [...new Set([...FIXED_TAGS, ...tags].map((t) => t.replace(/[#\s]/g, '')).filter(Boolean))].map((t) => `#${t}`).join(' ');

type Cell = { html: string; text: string };
type Block = { t: 'p'; html: string; text: string } | { t: 'hr' } | { t: 'table'; rows: Cell[][]; /** 첫 줄이 머리인지 (아니면 첫 칸이 이름) */ head?: boolean };

/** tableAsText: 에디터에서 표가 깨질 때 「항목: 값」 줄글로 */
export function renderBlog(p: Post, { tableAsText = false, mark: m = noMark }: { tableAsText?: boolean; mark?: Mark } = {}): { title: string; html: string; text: string; tags: string } {
  const { main, facts: f } = filled(p);
  if (!main) return { title: '', html: '', text: '', tags: '' };
  const def = POST_TYPES[p.type];
  const b: Block[] = [];
  const put = (s: string, path?: string) => b.push({ t: 'p', html: path ? m(path, escBr(s)) : escBr(s), text: unstyle(s).trim() });
  const title = (s: string, path?: string, no = '') => b.push({ t: 'hr' }, { t: 'p', html: `<strong>${esc(no)}${path ? m(path, esc(s)) : esc(s)}</strong>`, text: `■ ${no}${s}` });
  const pair = (l: string, s: string, sign = '', at?: string) => {
    const label = at ? m(`${at}|label`, esc(l)) : esc(l);
    const body = at ? m(`${at}|text`, escBr(s)) : escBr(s);
    b.push({ t: 'p', html: `${l ? `<strong>${esc(sign)}${label}</strong><br>` : esc(sign)}${body}`, text: `${sign}${l ? `${l}\n` : ''}${unstyle(s).trim()}` });
  };
  /** 자료에서 뽑은 값 두 칸 표 */
  const rows = (r: [string, string][]) =>
    tableAsText
      ? r.forEach(([n, v]) => b.push({ t: 'p', html: `<strong>${esc(n)}</strong>: ${m('', esc(v))}`, text: `${n}: ${v}` }))
      : b.push({ t: 'table', rows: r.map(([n, v]) => [{ html: esc(n), text: n }, { html: m('', esc(v)), text: v }]) });
  const grid = (s: Section) => {
    const t = s.table;
    if (!t) return;
    const cell = (r: number, c: number, v: string): Cell => ({ html: m(`s|${s.id}|t|${r}|${c}`, esc(v)), text: v });
    if (!tableAsText) return void b.push({ t: 'table', head: true, rows: [t.headers.map((v, c) => cell(-1, c, v)), ...t.rows.map((r, i) => r.map((v, c) => cell(i, c, v)))] });
    t.rows.forEach((r, i) => b.push({ t: 'p', html: r.map((v, c) => `${c ? `${esc(t.headers[c] ?? '')}: ` : '• '}${cell(i, c, v).html}`).join('<br>'), text: r.map((v, c) => `${c ? `${t.headers[c]}: ` : '• '}${v}`).join('\n') }));
  };
  const link = (name: string, u: string) => safeUrl(u) && b.push({ t: 'p', html: `<a href="${safeUrl(u)}">${esc(name)}</a>`, text: `${name}: ${u}` });
  const linkName = def.link?.auto || p.type === 'tech' ? `${productOf(f) || '제품'} 보러 가기` : `${def.link?.label.replace(/ (?:보기 )?링크$/, '')} 보러 가기`;
  const section = (s: Section, sign: (i: number) => string) => {
    s.paragraphs.forEach((t, i) => put(t, `s|${s.id}|p|${i}`));
    grid(s);
    s.items.forEach((it, i) => pair(it.label, it.text, sign(i), `s|${s.id}|i|${i}`));
  };

  if (!def.customer) put('[이미지: 썸네일]');
  if (main.greeting) put(main.greeting, 'greeting');
  if (def.customer) {
    if (main.summary) put(main.summary);
    rows(clientRows(p));
  }
  const photos = p.images.filter((i) => i.role === 'photo').length;
  let no = 0;
  for (const d of def.sections) {
    if (d.id === 'client' || d.id === 'cta') continue; // 위 요약 표와 같다 · 맺음말이 대신한다
    const s = main.sections.find((x) => x.id === d.id);
    if (d.id === 'intro') {
      // 도입은 제목 없이 인사말에 이어 쓰고, 대표 링크를 바로 아래에 둔다
      if (s) section(s, () => '• ');
      if (def.link?.label.startsWith('제품') && safeUrl(p.links.product)) put('[이미지: 제품 사진 400×400]');
      link(linkName, p.links.product);
      continue;
    }
    const start = () => title(s?.heading || d.heading, s && `s|${s.id}|heading`, d.id.startsWith('body-') ? `${++no}. ` : '');
    if (d.id === 'photos') {
      start();
      for (let i = 1; i <= Math.max(photos, 1); i++) put(`[이미지: 현장 사진 ${i}]`);
    } else if (d.id === 'specs') {
      if (!f?.specs.length) continue;
      start();
      put('[이미지: 제품 사진]');
      rows(f.specs.map((x) => [x.label, x.value]));
    } else if (d.id === 'support') {
      start();
      put(SUPPORT.lead);
      SUPPORT.items.forEach(([l, t]) => pair(l, t, '• '));
    } else if (d.id === 'inquiry') {
      start();
      put(INQUIRY.text);
      INQUIRY.lines.forEach((l) => put(l));
    } else if (s) {
      start();
      if (d.image) put(`[이미지: ${d.image}]`);
      section(s, (i) => (d.id === 'faq' ? 'Q. ' : d.id === 'steps' || d.id === 'recommend' ? `${i + 1}. ` : '• '));
    }
  }
  b.push({ t: 'hr' });
  (p.links.more ?? []).forEach((l) => link(`${l.label} 보러 가기`, l.url));
  if (main.closing) put(main.closing, 'closing');
  if (def.customer) link(linkName, p.links.product);
  if (def.footer) link('견적문의 하러 가기', p.links.estimate);
  else put('감사합니다.');

  const row = (r: Cell[], bold: (c: number) => boolean) => `<tr>${r.map((x, c) => `<td>${bold(c) ? `<strong>${x.html}</strong>` : x.html}</td>`).join('')}</tr>`;
  const html = b.map((x) => (x.t === 'hr' ? '<hr>' : x.t === 'p' ? `<p>${x.html}</p>` : `<table border="1"><tbody>${x.rows.map((r, i) => row(r, (c) => (x.head ? i === 0 : c === 0))).join('')}</tbody></table>`)).join('');
  const text = b.map((x) => (x.t === 'hr' ? '' : x.t === 'p' ? x.text : x.rows.map((r) => r.map((c) => c.text).join(x.head ? ' | ' : ': ')).join('\n'))).join('\n\n').replace(/\n{3,}/g, '\n\n');
  return { title: `${def.blogTag} ${main.titleBlog}`, html, text, tags: hashtagLine(main.hashtags) };
}
