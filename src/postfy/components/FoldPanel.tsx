import { type ReactNode, useId } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@its-mkt/its-ui';

interface Props { title: string; /** 펼쳤을 때 / 접었을 때 제목 옆 설명 */ hint: ReactNode; closedHint: ReactNode; open: boolean; onOpen: (v: boolean) => void; disabled?: boolean; className?: string; children: ReactNode }

/** 꼭 볼 필요는 없는 칸 — 접어 둔다. 접어도 적던 내용이 남게 숨기기만 하고, 만드는 중(disabled)에도 여닫을 수 있다 */
export default function FoldPanel({ title, hint, closedHint, open, onOpen, disabled, className = '', children }: Props) {
  const body = useId();
  const act = open ? '접기' : '펼치기';
  return (
    <section className="panel">
      <div className="pf-foldhead">
        <h2 className="panel__title">{title} <small>{open ? hint : closedHint}</small></h2>
        <Button size="sm" icon={open ? ChevronUp : ChevronDown} iconPosition="end" aria-label={`${title} ${act}`} aria-expanded={open} aria-controls={body} onClick={() => onOpen(!open)}>{act}</Button>
      </div>
      <fieldset id={body} className={`pf-foldbody ${className}`} hidden={!open} disabled={disabled}>{children}</fieldset>
    </section>
  );
}
