import { useState } from 'react';
import { Bold, Italic, Link, Redo2, Strikethrough, Type, Underline, Undo2, Unlink } from 'lucide-react';
import { Button, TextInput } from '@its-mkt/its-ui';
import { type Color, type Size, type Style, COLORS, linkOk } from '../../../shared/richText';
import type { EditHistory } from '../../lib/useEditHistory';
import { Tip } from '../../components/ui';
import { COLOR } from '../lib/render/style';

export type Cmd = { k: 'b' | 'i' | 'u' | 's' } | { k: 'color'; v: Color | null } | { k: 'size'; v: Size | null } | { k: 'link'; v: string | null };
/** 고치는 자리의 지금 모양. 서식을 쓸 수 없는 자리면 null */
export type Now = (Style & { /** 원래 굵은 자리라 굵게가 소용없다 */ heavy: boolean; /** 고른 글자가 있는지 */ range: boolean }) | null;

const COLOR_NAME: Record<Color, string> = { red: '빨강', blue: '파랑', green: '초록', gray: '회색' };
const SIZES: [Size | null, string][] = [['big', '크게'], [null, '보통'], ['small', '작게']];

/** 미리보기 위 도구 막대. 누를 때 글자 선택이 풀리지 않게 초점을 옮기지 않는다 */
export default function StyleBar({ now, off, history, onRun, onHistory }: { now: Now; off: boolean; history: EditHistory; onRun: (c: Cmd) => void; onHistory: (k: 'undo' | 'redo') => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const keep = (e: React.MouseEvent) => e.preventDefault();
  const tool = (label: string, icon: typeof Bold, go: () => void, disabled: boolean, on?: boolean) => (
    <Tip content={label}><Button size="sm" iconOnly icon={icon} aria-label={label} aria-pressed={on} className={on ? 'is-on' : undefined} disabled={off || disabled} onMouseDown={keep} onClick={go} /></Tip>
  );
  const bad = url !== null && !!url.replace(/^https?:\/\/$/, '') && !linkOk(url.trim());
  const apply = () => {
    if (url === null || !linkOk(url.trim())) return;
    onRun({ k: 'link', v: url.trim() });
    setUrl(null);
  };
  return (
    <div className="pf-tools" role="toolbar" aria-label="글자 꾸미기">
      <span className="pf-tools__set">
        {tool('되돌리기 (Ctrl+Z)', Undo2, () => onHistory('undo'), !history.canUndo)}
        {tool('다시 실행 (Ctrl+Y)', Redo2, () => onHistory('redo'), !history.canRedo)}
      </span>
      <span className="pf-tools__set">
        {tool(now?.heavy ? '이미 굵은 글자입니다' : '굵게 (Ctrl+B)', Bold, () => onRun({ k: 'b' }), !now || now.heavy, !!now?.b)}
        {tool('기울임 (Ctrl+I)', Italic, () => onRun({ k: 'i' }), !now, !!now?.i)}
        {tool('밑줄 (Ctrl+U)', Underline, () => onRun({ k: 'u' }), !now, !!now?.u)}
        {tool('취소선', Strikethrough, () => onRun({ k: 's' }), !now, !!now?.s)}
      </span>
      <span className="pf-tools__set" role="group" aria-label="글자색">
        {[null, ...COLORS].map((c) => {
          const label = c ? `글자색 ${COLOR_NAME[c]}` : '글자색 원래대로';
          const on = !!now && (now.color ?? null) === c;
          return (
            <Tip key={label} content={label}>
              <Button size="sm" iconOnly icon={Type} aria-label={label} aria-pressed={on} className={on ? 'is-on' : undefined} style={c ? { color: COLOR[c] } : undefined} disabled={off || !now?.range} onMouseDown={keep} onClick={() => onRun({ k: 'color', v: c })} />
            </Tip>
          );
        })}
      </span>
      <span className="pf-tools__set" role="group" aria-label="글자 크기">
        {SIZES.map(([v, label]) => {
          const on = !!now && (now.size ?? null) === v;
          return <Button key={label} size="sm" aria-label={`글자 크기 ${label}`} aria-pressed={on} className={on ? 'is-on' : undefined} disabled={off || !now?.range} onMouseDown={keep} onClick={() => onRun({ k: 'size', v })}>{label}</Button>;
        })}
      </span>
      <span className="pf-tools__set">
        {tool(now?.a ? '링크 주소 고치기' : '링크 걸기 — 글자를 먼저 고르세요', Link, () => setUrl(url === null ? now?.a ?? 'https://' : null), !now || (!now.range && !now.a), url !== null)}
        {tool('링크 빼기', Unlink, () => (setUrl(null), onRun({ k: 'link', v: null })), !now?.a)}
      </span>
      {url !== null && now && (
        <form className="pf-tools__link" onSubmit={(e) => { e.preventDefault(); apply(); }}>
          <TextInput aria-label="링크 주소" autoFocus value={url} aria-invalid={bad} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setUrl(null)} />
          <Button size="sm" onClick={() => setUrl(null)}>취소</Button>
          <Button size="sm" variant="primary" type="submit" disabled={!linkOk(url.trim())}>링크 걸기</Button>
          {bad && <span className="msg msg--error" role="alert">https:// 로 시작하는 주소만 걸 수 있습니다.</span>}
        </form>
      )}
    </div>
  );
}
