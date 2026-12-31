// 미리보기에서 바로 고치기 — 글자마다 「어디의 글인지」(path)를 붙이고, 고친 글자를 그 자리에 되돌려 넣는다 (2026-12-31 사용자)
// path: titleItket · titleBlog · greeting · closing · digest|0 · s|<섹션>|heading · s|<섹션>|p|0 · s|<섹션>|i|0|label · s|<섹션>|t|<줄, 머리는 -1>|<칸>
// 서식은 shared/richText.ts 의 표시로 글 안에 적는다 (Claude 가 쓴 글의 태그는 validate 가 지운다)
import type { Post, Section } from '../../../shared/post';
import { type Run, type Style, COLORS, linkOk, runsText, tidyStyle } from '../../../shared/richText';
import { COLOR, SIZE, escBr } from './render/style';

/** 고칠 수 있는 글자를 감싼다. 복사할 글에는 감싸지 않는다 */
export type Mark = (/** 빈 글자면 자료에서 뽑은 값 */ path: string, html: string) => string;
export const noMark: Mark = (_p, html) => html;
export const editMark: Mark = (path, html) => (path ? `<span data-e="${path}">${html}</span>` : `<span data-fact>${html}</span>`);

/** 서식을 쓸 수 있는 자리 — 제목·이름·표는 글자만 */
export const isRich = (path: string) => /^(greeting|closing|digest\|\d+|s\|[^|]+\|(p\|\d+|i\|\d+\|text))$/.test(path);
/** 줄바꿈까지 정리한 글자 (화면에 보이는 것과 같게) */
export const norm = (s: string) => s.trim().replace(/\s*\n\s*/g, '\n');

type MainKey = 'titleItket' | 'titleBlog' | 'greeting' | 'closing';
const isMain = (k: string): k is MainKey => ['titleItket', 'titleBlog', 'greeting', 'closing'].includes(k);

export function readAt(p: Post, path: string): string {
  const [k, id, part, a, b] = path.split('|');
  if (k === 'digest') return p.social?.digest[+id] ?? '';
  if (isMain(k)) return p.main?.[k] ?? '';
  const s = p.main?.sections.find((x) => x.id === id);
  if (!s) return '';
  if (part === 'heading') return s.heading;
  if (part === 'p') return s.paragraphs[+a] ?? '';
  if (part === 'i') return s.items[+a]?.[b as 'label' | 'text'] ?? '';
  return (+a < 0 ? s.table?.headers[+b] : s.table?.rows[+a]?.[+b]) ?? '';
}

const put = <T,>(l: T[], i: number, v: T) => l.map((x, n) => (n === i ? v : x));
const drop = <T,>(l: T[], i: number) => l.filter((_, n) => n !== i);

function editSection(s: Section, part: string, a: number, b: string, text: string): Section {
  if (part === 'heading') return text ? { ...s, heading: text } : s;
  if (part === 'p') return { ...s, paragraphs: text ? put(s.paragraphs, a, text) : drop(s.paragraphs, a) };
  if (part === 'i') return { ...s, items: !text && b === 'text' ? drop(s.items, a) : put(s.items, a, { ...s.items[a], [b]: text }) };
  if (!s.table) return s;
  return { ...s, table: a < 0 ? { ...s.table, headers: put(s.table.headers, +b, text) } : { ...s.table, rows: put(s.table.rows, a, put(s.table.rows[a], +b, text)) } };
}

/** 고친 글자를 넣는다. 문단·항목 내용을 모두 지우면 그 줄이 빠지고, 제목은 비울 수 없다 */
export function writeAt(p: Post, path: string, value: string): Post {
  const text = norm(value);
  const [k, id, part, a, b] = path.split('|');
  if (k === 'digest') return p.social ? { ...p, social: { ...p.social, digest: text ? put(p.social.digest, +id, text) : drop(p.social.digest, +id) } } : p;
  if (!p.main) return p;
  if (isMain(k)) return !text && k.startsWith('title') ? p : { ...p, main: { ...p.main, [k]: text } };
  return { ...p, main: { ...p.main, sections: p.main.sections.map((s) => (s.id === id ? editSection(s, part, +a, b, text) : s)) } };
}

/** gone 을 비워 그 줄이 빠진 뒤 path 가 가리킬 자리. 같은 자리가 없어졌으면 빈 글자 */
export function shiftPath(path: string, gone: string): string {
  const [a, g] = [path.split('|'), gone.split('|')];
  const at = g[0] === 'digest' ? 1 : g[2] === 'p' || g[2] === 'i' ? 3 : 0;
  if (!at || a.length <= at || a.slice(0, at).join('|') !== g.slice(0, at).join('|')) return path;
  if (a[at] === g[at]) return '';
  if (+a[at] > +g[at]) a[at] = String(+a[at] - 1);
  return a.join('|');
}

/** 고치는 동안 보일 모습 — {{고객사}} 자리 표시가 그대로 보인다 */
export const rawHtml = (s: string) => escBr(s);

/** 이 글자가 받은 서식 — 가까운 것이 이긴다. 정해 둔 색·크기가 아니면 원래 모양으로 본다 */
export function styleOf(node: Node, root: Node): Style {
  const st: Style = {};
  let color: string | undefined;
  let size: string | undefined;
  let bold: boolean | undefined;
  for (let e = node.nodeType === 1 ? (node as HTMLElement) : node.parentElement; e && e !== root; e = e.parentElement) {
    const t = e.tagName;
    if (t === 'A') st.a ??= e.getAttribute('href') ?? undefined;
    if (t === 'I' || t === 'EM') st.i = true;
    if (t === 'U') st.u = true;
    if (t === 'S' || t === 'STRIKE' || t === 'DEL') st.s = true;
    const w = e.style.fontWeight;
    bold ??= w ? w === 'bold' || +w >= 600 : t === 'B' || t === 'STRONG' ? true : undefined;
    color ??= e.getAttribute('color') || (t !== 'A' && e.style.color) || undefined;
    size ??= e.getAttribute('size') || e.style.fontSize || undefined;
  }
  if (bold) st.b = true;
  const hex = color?.startsWith('rgb') ? `#${color.match(/\d+/g)!.slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('')}` : color?.toLowerCase();
  st.color = COLORS.find((c) => COLOR[c] === hex);
  st.size = size === '5' || size === SIZE.big ? 'big' : size === '2' || size === SIZE.small ? 'small' : undefined;
  if (st.a && !linkOk(st.a)) delete st.a;
  return st;
}

/** 고친 화면 → 서식이 붙은 글자 토막 */
export function domRuns(root: HTMLElement, rich = true): Run[] {
  const runs: Run[] = [];
  const add = (n: Node, text: string) => runs.push({ ...(rich ? styleOf(n, root) : {}), text });
  const walk = (el: Node) => {
    for (const n of el.childNodes) {
      if (n.nodeType === 3) add(n, (n.nodeValue ?? '').replace(/\u00a0/g, ' '));
      else if (n.nodeType !== 1) continue;
      else if ((n as Element).tagName === 'BR') add(n, '\n');
      else {
        if (/^(DIV|P)$/.test((n as Element).tagName) && runs.length && !runs.at(-1)!.text.endsWith('\n')) add(n, '\n');
        walk(n);
      }
    }
  };
  walk(root);
  return runs;
}
/** 고친 화면 → 글자. 정해 둔 서식만 표시로 남기고 나머지는 버린다 */
export const domText = (root: HTMLElement, rich: boolean) => tidyStyle(runsText(domRuns(root, rich)));

/** 글자·줄바꿈을 한 칸씩 센 자리 — 화면을 다시 그린 뒤 고른 글자를 되찾는다 */
export function pointAt(root: HTMLElement, node: Node, offset: number): number {
  const r = root.ownerDocument.createRange();
  r.selectNodeContents(root);
  r.setEnd(node, offset);
  const c = r.cloneContents();
  return (c.textContent?.length ?? 0) + c.querySelectorAll('br').length;
}
export function pointOf(root: HTMLElement, at: number): [Node, number] {
  const w = root.ownerDocument.createTreeWalker(root, 5 /* 요소·글자 */);
  let left = at;
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) {
      if (left <= n.nodeValue!.length) return [n, left];
      left -= n.nodeValue!.length;
    } else if ((n as Element).tagName === 'BR') {
      const i = [...n.parentNode!.childNodes].indexOf(n as ChildNode);
      if (!left) return [n.parentNode!, i];
      left--;
    }
  }
  return [root, root.childNodes.length];
}
