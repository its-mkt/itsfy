// 글 → 네이버 블로그 붙여넣기용 (docs/postfy-plan.md 10-2) — p·strong·table·a·br·hr 만 쓴다. 하단 고정 양식은 사람이 기존 글에서 복사
import { type Post, FIXED_TAGS, POST_TYPES, productOf } from '../../../../shared/post';
import { filled } from '../../../../shared/postCheck';
import { clientRows } from './itket';
import { INQUIRY, SUPPORT, esc, escBr, safeUrl } from './style';

export const hashtagLine = (tags: string[]) => [...new Set([...FIXED_TAGS, ...tags].map((t) => t.replace(/[#\s]/g, '')).filter(Boolean))].map((t) => `#${t}`).join(' ');

type Block = { t: 'p'; html: string; text: string } | { t: 'hr' } | { t: 'table'; rows: [string, string][] };
const para = (s: string): Block => ({ t: 'p', html: escBr(s), text: s.trim() });
const title = (s: string): Block => ({ t: 'p', html: `<strong>${esc(s)}</strong>`, text: `■ ${s}` });
const pair = (l: string, s: string, mark = ''): Block => ({ t: 'p', html: `${l ? `<strong>${esc(mark + l)}</strong><br>` : esc(mark)}${escBr(s)}`, text: `${mark}${l ? `${l}\n` : ''}${s.trim()}` });

/** tableAsText: 에디터에서 표가 깨질 때 「항목: 값」 줄글로 */
export function renderBlog(p: Post, { tableAsText = false } = {}): { title: string; html: string; text: string; tags: string } {
  const { main } = filled(p);
  if (!main) return { title: '', html: '', text: '', tags: '' };
  const f = p.facts;
  const def = POST_TYPES[p.type];
  const b: Block[] = [];
  const rows = (r: [string, string][]) => (tableAsText ? r.forEach(([n, v]) => b.push({ t: 'p', html: `<strong>${esc(n)}</strong>: ${esc(v)}`, text: `${n}: ${v}` })) : b.push({ t: 'table', rows: r }));
  const photos = p.images.filter((i) => i.role === 'photo').length;

  if (main.greeting) b.push(para(main.greeting));
  if (main.summary) b.push(para(main.summary));
  rows(clientRows(p));
  for (const d of def.sections) {
    if (d.id === 'client' || d.id === 'cta') continue; // 위 요약 표와 같다 · 맺음말이 대신한다
    const s = main.sections.find((x) => x.id === d.id);
    const start = () => b.push({ t: 'hr' }, title(s?.heading || d.heading));
    if (d.id === 'photos') {
      start();
      for (let i = 1; i <= Math.max(photos, 1); i++) b.push(para(`[이미지: 현장 사진 ${i}]`));
    } else if (d.id === 'specs') {
      if (!f?.specs.length) continue;
      start();
      b.push(para('[이미지: 제품 사진]'));
      rows(f.specs.map((x) => [x.label, x.value]));
    } else if (d.id === 'support') {
      start();
      b.push(para(SUPPORT.lead), ...SUPPORT.items.map(([l, t]) => pair(l, t, '• ')));
    } else if (d.id === 'inquiry') {
      start();
      b.push(para(INQUIRY.text), ...INQUIRY.lines.map(para));
    } else if (s) {
      start();
      b.push(...s.paragraphs.map(para));
      s.items.forEach((it, i) => b.push(pair(it.label, it.text, d.id === 'faq' ? 'Q. ' : d.id === 'steps' || d.id === 'recommend' ? `${i + 1}. ` : '• ')));
    }
  }
  b.push({ t: 'hr' });
  if (main.closing) b.push(para(main.closing));
  const links: [string, string][] = [[`${productOf(f) || '제품'} 보러 가기`, p.links.product], ['견적문의 하러 가기', p.links.estimate]];
  for (const [n, u] of links) if (safeUrl(u)) b.push({ t: 'p', html: `<a href="${safeUrl(u)}">${esc(n)}</a>`, text: `${n}: ${u}` });

  const html = b
    .map((x) => (x.t === 'hr' ? '<hr>' : x.t === 'p' ? `<p>${x.html}</p>` : `<table border="1"><tbody>${x.rows.map(([n, v]) => `<tr><td><strong>${esc(n)}</strong></td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`))
    .join('');
  const text = b.map((x) => (x.t === 'hr' ? '' : x.t === 'p' ? x.text : x.rows.map(([n, v]) => `${n}: ${v}`).join('\n'))).join('\n\n').replace(/\n{3,}/g, '\n\n');
  return { title: `${def.blogTag} ${main.titleBlog}`, html, text, tags: hashtagLine(main.hashtags) };
}
