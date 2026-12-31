import type { MouseEvent } from 'react';
import type { View } from '../components/Header';
import { urlOf } from './tools';

/**
 * Pagefy 메뉴 — 넓은 화면은 머리(Header), 휴대폰은 서랍(ToolSidebar)이 같은 목록을 쓴다 (2026-12-30).
 * 메뉴 이름 (2026-11-26 사용자) — 변환 · 변환 이력 · 도움말.
 * 「쇼핑몰 미리보기」는 뺐다 (2026-11-30) — 결과 화면의 「에디터 미리보기」 모달과 같은 화면이라. 직접 붙여넣기는 변환 이력 머리의 단추로.
 * 관리자는 관리자만 가끔 쓰는 화면이라 프로필 드롭다운으로 옮겼다 (2026-11-26 사용자)
 */
const MENU: { view: View; label: string; page: '' | 'jobs' | 'help' }[] = [
  { view: 'work', label: '변환', page: '' },
  { view: 'jobs', label: '변환 이력', page: 'jobs' },
  { view: 'help', label: '도움말', page: 'help' },
];

/** 그냥 누르면 새로고침 없이 화면만 바꾸고, 새 탭 열기(가운데 클릭·Ctrl 등)는 주소로 */
export const inApp = (go: () => void) => (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  go();
};

/**
 * 「변환」은 로고와 같다 (2026-11-27 사용자): 다른 화면이면 변환 화면으로 돌아오고, 변환 화면에서 누르면 첫 화면(PSD 올리기 + 최근 작업).
 * 만드는 중·읽는 중에는 onHome 이 그대로 둔다
 */
export const menuItems = (onView: (v: View) => void, onHome: () => void) =>
  MENU.map(({ view, label, page }) => ({
    key: view,
    label,
    href: urlOf('pagefy', page),
    onClick: inApp(() => (view === 'work' ? onHome() : onView(view))),
  }));
