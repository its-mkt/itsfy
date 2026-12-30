// 공용 선택 상자 — 사내 라이브러리 its-ui Dropdown (1.2.0~: 묶음 제목 · 창 안에서 Esc 는 목록만 닫기)
// 화면 코드가 쓰던 props(옵션·묶음·size·title)를 그대로 받아 Dropdown 으로 넘기는 얇은 이음새다.
// 바깥 .sel-dd 가 폭을 정한다 (모양은 _radix.scss)
import type { ReactNode } from 'react';
import { Dropdown, type DropdownItem } from '@its-mkt/its-ui';

export interface SelectOption<V extends string | number> {
  value: V;
  label: ReactNode;
  /** 마우스를 올리면 보이는 글자 (label 이 글자가 아닐 때 이름 대신) */
  text?: string;
  disabled?: boolean;
}
export interface SelectGroup<V extends string | number> {
  group: string;
  options: SelectOption<V>[];
}
type Item<V extends string | number> = SelectOption<V> | SelectGroup<V>;

interface Props<V extends string | number> {
  value: V;
  onChange: (v: V) => void;
  options: Item<V>[];
  'aria-label': string;
  /** sm = 도구 줄 글자 · md = 본문 글자 (높이는 둘 다 its-ui 조작부 2rem) */
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
  title?: string;
}

const isGroup = <V extends string | number>(i: Item<V>): i is SelectGroup<V> => 'group' in i;
const toOption = <V extends string | number>(o: SelectOption<V>) => ({ value: o.value, label: o.label, disabled: o.disabled, title: o.text });

export default function Select<V extends string | number>({ value, onChange, options, size = 'md', disabled, className, title, ...rest }: Props<V>) {
  const items: DropdownItem<V>[] = options.map((i) => (isGroup(i) ? { group: i.group, options: i.options.map(toOption) } : toOption(i)));
  return (
    <span className={`sel-dd sel-dd--${size}${className ? ` ${className}` : ''}`} title={title}>
      {/* fixedMenu — 표·창 안에서도 목록이 잘리지 않게 화면 기준으로 띄운다 */}
      <Dropdown<V> options={items} value={value} onChange={onChange} aria-label={rest['aria-label']} disabled={disabled} fixedMenu />
    </span>
  );
}
