import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { type EditHistory, historyKey } from '../../lib/useEditHistory';
import { domRuns, domText, isRich, norm, pointAt, pointOf, rawHtml, shiftPath, styleOf } from '../lib/inline';
import { applyStyle, runsText, tidyStyle } from '../../../shared/richText';
import StyleBar, { type Cmd, type Now } from './StyleBar';

interface Props {
  title: string;
  /** 고칠 자리를 표시한 글 (render… 의 editMark) */
  html: string;
  /** 글을 넣을 문서 틀 */
  page: (body: string) => string;
  /** 고칠 수 없는 이유 */
  off: string;
  read: (path: string) => string;
  onEdit: (path: string, text: string) => void;
  /** 자료에서 뽑은 값을 눌렀을 때 */
  onFact: () => void;
  /** 글 전체의 되돌리기 기록 */
  history: EditHistory;
}

const CSS = `<style>
[data-e]{cursor:text;border-radius:3px;outline:1px dashed transparent;outline-offset:3px;transition:outline-color .15s}
[data-e][contenteditable=true]:hover{outline-color:#1d63ed}[data-e][contenteditable=true]:focus{outline:2px solid #1d63ed}
[data-e]:empty::before{content:'(비어 있음)';color:#94a3b8;font-weight:400}
[data-fact]{cursor:pointer;outline:1px dashed transparent;outline-offset:2px}[data-fact]:hover{outline-color:#94a3b8}
</style>`;

const TYPE_NEXT = { b: 'bold', i: 'italic', u: 'underline', s: 'strikeThrough' } as const;
const pathOf = (el: HTMLElement) => el.dataset.e!;
const textOf = (el: HTMLElement) => norm(domText(el, isRich(pathOf(el))));

/**
 * 채널 미리보기에서 글자를 눌러 바로 고친다. 고친 글자는 글(post)에 들어가고 모양은 늘 코드가 다시 만든다 — 이 화면의 HTML 은 저장하지 않는다.
 * 스크립트는 막고(sandbox) 같은 출처만 허용해 이 화면이 글자를 읽는다
 */
export default function EditFrame({ title, html, page, off, read, onEdit, onFact, history }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [doc] = useState(() => page('') + CSS);
  const [style, setStyle] = useState<Now>(null);
  const now = useRef({ html, off, read, onEdit, onFact, history });
  now.current = { html, off, read, onEdit, onFact, history };
  /** 고치는 중인 자리. last = 마지막으로 글에 넣은 글자 */
  const cur = useRef<{ el: HTMLElement; origin: string; last: string } | null>(null);
  const timer = useRef(0);
  const jump = useRef(history.jump);

  /** 통째로 바꾸는 중 — 이때 나오는 focusout 은 고친 것이 아니다 */
  const swap = useRef(false);
  /** 방금 비워서 빠진 줄 */
  const gone = useRef('');
  /** 마지막으로 그린 글의 뼈대. 지금 화면과 견주지 않는다 — 크롬 확장이 끼워 넣은 것 때문에 고른 자리가 풀린다 */
  const drawn = useRef('');

  /** 바뀐 글자만 갈아 끼운다 — 고치는 자리와 스크롤이 그대로 남게. 구성이 달라졌으면 통째로 */
  const draw = () => {
    const d = frame.current?.contentDocument;
    if (!d?.body) return;
    const next = d.createElement('div');
    // 펼침 상자는 띄어쓰기를 누를 때마다 접힌다 → 고치는 화면에서는 늘 펼친다
    next.innerHTML = now.current.html.replace(/<(\/?)(?:details|summary)(?=[\s>])/g, '<$1div');
    for (const e of next.querySelectorAll<HTMLElement>('[data-e]')) {
      e.setAttribute('contenteditable', String(!now.current.off));
      e.setAttribute('role', 'textbox');
      e.setAttribute('aria-label', '눌러서 고치기');
    }
    for (const e of next.querySelectorAll('[data-fact]')) e.setAttribute('title', '자료에서 뽑은 값입니다. 누르면 고치는 곳으로 갑니다');
    const frameOnly = next.cloneNode(true) as Element;
    frameOnly.querySelectorAll('[data-e]').forEach((e) => (e.textContent = ''));
    const same = drawn.current === frameOnly.innerHTML;
    drawn.current = frameOnly.innerHTML;
    // 되돌렸으면 고치던 자리도 새 글로 그린다
    const redo = jump.current !== now.current.history.jump;
    jump.current = now.current.history.jump;
    if (redo || !same) {
      // 줄이 빠지면 뒤의 자리 번호가 당겨진다 → 누르고 있던 글자를 새 자리에서 다시 잡는다
      const on = cur.current?.el.dataset.e;
      const to = on && (gone.current ? shiftPath(on, gone.current) : on);
      swap.current = true;
      clearTimeout(timer.current);
      cur.current = null;
      d.body.replaceChildren(next);
      swap.current = false;
      gone.current = '';
      const el = to && [...next.querySelectorAll<HTMLElement>('[data-e]')].find((e) => e.dataset.e === to);
      if (el) (el.focus({ preventScroll: true }), d.getSelection()?.selectAllChildren(el), d.getSelection()?.collapseToEnd());
      else setStyle(null);
      return;
    }
    const from = [...next.querySelectorAll('[data-e]')];
    [...d.querySelectorAll('[data-e]')].forEach((e, i) => {
      if (e !== cur.current?.el && e.innerHTML !== from[i].innerHTML) e.innerHTML = from[i].innerHTML;
    });
  };
  useEffect(draw, [html, off, history.jump]);

  /** 고친 글자를 글에 넣는다 */
  const commit = () => {
    const c = cur.current;
    clearTimeout(timer.current);
    if (!c?.el.isConnected) return;
    const text = textOf(c.el);
    if (text === c.last) return;
    c.last = text;
    now.current.onEdit(pathOf(c.el), text);
  };
  /** 커서 자리의 모양을 도구 막대에 알린다 */
  const report = () => {
    const [d, c] = [frame.current?.contentDocument, cur.current];
    const sel = d?.getSelection();
    if (!c || !isRich(pathOf(c.el))) return setStyle(null);
    if (!sel?.rangeCount || !c.el.contains(sel.anchorNode)) return;
    const r = sel.getRangeAt(0);
    // 고른 범위의 첫 글자 기준. 커서만 있으면 커서가 든 글자
    const [n] = r.collapsed ? [r.startContainer] : pointOf(c.el, pointAt(c.el, r.startContainer, r.startOffset) + 1);
    setStyle({ ...styleOf(n, c.el), heavy: +getComputedStyle(c.el).fontWeight >= 600, range: !r.collapsed });
  };
  const run = (cmd: Cmd) => {
    const [d, c] = [frame.current?.contentDocument, cur.current];
    if (!d || !c || now.current.off || !isRich(pathOf(c.el)) || (cmd.k === 'b' && +getComputedStyle(c.el).fontWeight >= 600)) return;
    flushSync(commit); // 앞서 친 글자는 따로 한 단계로
    now.current.history.cut();
    frame.current!.contentWindow!.focus();
    c.el.focus({ preventScroll: true }); // 고른 글자는 그대로 남는다
    const sel = d.getSelection()!;
    if (!sel.rangeCount || !c.el.contains(sel.anchorNode)) return;
    if (sel.isCollapsed) {
      // 링크 안에 커서만 있으면 그 링크 전체
      const a = cmd.k === 'link' && (sel.anchorNode!.nodeType === 1 ? (sel.anchorNode as Element) : sel.anchorNode!.parentElement)?.closest('a');
      if (a && c.el.contains(a)) sel.selectAllChildren(a);
      else {
        // 이어서 칠 글자의 서식 — 치고 나면 글에 들어간다
        d.execCommand('styleWithCSS', false, 'false');
        if (cmd.k in TYPE_NEXT) d.execCommand(TYPE_NEXT[cmd.k as keyof typeof TYPE_NEXT]);
        return;
      }
    }
    // 고른 글자의 서식을 바꿔 다시 그리고, 고른 자리를 되찾는다
    const r = sel.getRangeAt(0);
    const [from, to] = [pointAt(c.el, r.startContainer, r.startOffset), pointAt(c.el, r.endContainer, r.endOffset)];
    const next = applyStyle(domRuns(c.el), from, to, cmd.k === 'link' ? 'a' : cmd.k, 'v' in cmd ? cmd.v ?? undefined : undefined);
    c.el.innerHTML = rawHtml(tidyStyle(runsText(next)));
    sel.setBaseAndExtent(...pointOf(c.el, from), ...pointOf(c.el, to));
    flushSync(commit);
    now.current.history.cut();
    report();
  };
  const go = (k: 'undo' | 'redo') => {
    if (now.current.off) return;
    flushSync(commit);
    now.current.history[k]();
  };

  const wire = () => {
    drawn.current = '';
    const d = frame.current!.contentDocument!;
    const at = (e: Event) => (e.target as Element | null)?.closest?.<HTMLElement>('[data-e]') ?? null;
    d.addEventListener('focusin', (e) => {
      const el = at(e);
      if (!el || cur.current?.el === el) return; // 도구 막대에 다녀온 것은 이어서 고친다
      const origin = now.current.read(pathOf(el));
      // 가린 이름은 자리 표시({{고객사}})로 고쳐야 조사가 계속 맞는다
      if (origin.includes('{{')) {
        el.innerHTML = rawHtml(origin);
        d.getSelection()?.selectAllChildren(el);
        d.getSelection()?.collapseToEnd();
      }
      cur.current = { el, origin, last: textOf(el) };
      report();
    });
    d.addEventListener('focusout', (e) => {
      const el = at(e);
      if (!el || swap.current) return;
      // 다 지우면 줄이 빠지며 화면을 새로 그린다 → 누른 글자로 초점이 옮겨 간 뒤에 한다
      const [path, text, last] = [pathOf(el), textOf(el), cur.current?.last];
      if (text) commit();
      else if (last !== '') setTimeout(() => ((gone.current = path), now.current.onEdit(path, '')));
      setTimeout(() => {
        // 도구 막대(링크 칸 등)나 다른 창으로 나간 것이면 고치던 자리를 그대로 둔다 — 초점이 이 화면을 벗어나면 크롬은 activeElement 를 비운다
        const here = document.activeElement;
        const stay = here === frame.current ? d.activeElement === el : !!here?.closest('.pf-tools');
        if (cur.current?.el === el && !stay) (cur.current = null), setStyle(null);
        draw();
      }); // 바뀌지 않았거나 받아들이지 않은 글자(빈 제목 등)는 원래대로
    });
    // 벗어나지 않아도 잠깐 멈추면 넣는다 — 고치다가 창을 닫아도 남게. 다 지운 것은 벗어날 때만 (줄이 빠진다)
    d.addEventListener('input', () => {
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => cur.current && textOf(cur.current.el) && commit(), 400);
    });
    d.addEventListener('selectionchange', report);
    d.addEventListener('keydown', (e) => {
      if (historyKey(e, { undo: () => go('undo'), redo: () => go('redo') })) return;
      const el = at(e);
      if (!el || e.isComposing) return;
      const can = isRich(pathOf(el));
      if (e.key === 'Escape') (el.innerHTML = rawHtml(cur.current?.origin ?? now.current.read(pathOf(el)))), el.blur();
      else if (e.key === 'Enter') (e.preventDefault(), can ? d.execCommand('insertLineBreak') : el.blur());
      else if ((e.ctrlKey || e.metaKey) && /^[biu]$/i.test(e.key)) (e.preventDefault(), run({ k: e.key.toLowerCase() as 'b' | 'i' | 'u' }));
    });
    d.addEventListener('paste', (e) => {
      const el = at(e);
      e.preventDefault();
      const t = e.clipboardData?.getData('text/plain').replace(/\r/g, '') ?? '';
      if (el) d.execCommand('insertText', false, isRich(pathOf(el)) ? t : t.replace(/\s*\n\s*/g, ' '));
    });
    d.addEventListener('drop', (e) => e.preventDefault());
    d.addEventListener('click', (e) => {
      const t = e.target as Element;
      if (t.closest?.('a')) e.preventDefault();
      if (!at(e) && t.closest?.('[data-fact]')) now.current.onFact();
    });
    draw();
  };

  return (
    <div className="pf-edit">
      <StyleBar now={style} off={!!off} history={history} onRun={run} onHistory={go} />
      <p className="pf-why">{off || '글자를 누르면 바로 고치고, 글자를 골라 꾸밉니다. 고친 내용은 다른 채널 글에도 들어갑니다. 취소는 Esc.'}</p>
      <iframe ref={frame} className="pf-frame" title={title} sandbox="allow-same-origin" srcDoc={doc} onLoad={wire} />
    </div>
  );
}
