import { Fragment, type MouseEvent, useEffect } from 'react';
import { AppBrand, AppSidebar, NavItem, NavSection, useAppShell } from '@its-mkt/its-ui';
import { TOOLS, type ToolId } from '../lib/tools';
import { inApp } from '../lib/menu';
import { useShell } from '../lib/toolShell';
import type { PageTool } from '../../shared/pages';
import logo from '../assets/pagefy.svg';

/**
 * 왼쪽 도구 사이드바 (2026-12-30 사용자) — 맨 위 로고 + 도구 전환(아이콘·이름 한 줄). 도구 안 메뉴(변환·변환 이력·도움말)는 머리에 그대로.
 * Pagefy·Postfy 가 같이 쓴다 (current = 지금 도구). 휴대폰에서는 서랍(its-ui)이고, 머리에서 숨는 도구 메뉴를 그 도구 아래에 함께 보인다. 모양은 main.scss .tools
 */
interface Props {
  current: ToolId;
  /** 지금 도구의 메뉴 (머리와 같은 목록) */
  menu: { key: string; label: string; href: string; onClick: (e: MouseEvent) => void }[];
  onHome: () => void;
  homeBusy?: boolean;
  /** 켜진 메뉴 */
  view: string;
}

export default function ToolSidebar({ current, menu, onHome, homeBusy, view }: Props) {
  const { closeDrawer } = useAppShell();
  const { at, open, kept } = useShell();
  // 휴대폰에서 서랍을 연 채 뒤로 가면 — 숨은 서랍이 다음 도구의 스크롤을 막지 않게
  useEffect(() => {
    if (at !== current) closeDrawer();
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  /** 로고·지금 도구 — 첫 화면으로 (만드는 중이면 onHome 이 그대로 둔다) */
  const goHome = inApp(() => (closeDrawer(), onHome()));
  return (
    <AppSidebar
      className="tools"
      aria-label="itsfy 도구"
      brand={
        <AppBrand
          icon={<img src={logo} alt="" />}
          name="itsfy"
          href={TOOLS.find((t) => t.id === current)?.href}
          onClick={goHome}
          linkProps={{ 'aria-disabled': homeBusy || undefined, title: homeBusy ? '만드는 중에는 첫 화면으로 갈 수 없습니다' : '첫 화면으로' }}
        />
      }
    >
      <NavSection>
        {TOOLS.map((t) =>
          t.ready ? (
            <Fragment key={t.id}>
              <NavItem
                icon={t.icon}
                label={t.id in kept ? <span className="tools__off">{t.name} <small>{kept[t.id as PageTool]}</small></span> : t.name}
                active={t.id === current}
                href={t.href}
                onClick={t.id === current ? goHome : inApp(() => (closeDrawer(), open(t.id as PageTool)))}
              />
              {/* 휴대폰 서랍에서만 */}
              {t.id === current && menu.map(({ key, onClick, ...m }) => <NavItem key={key} className="tools__sub" active={key === view} {...m} onClick={(e: MouseEvent) => (closeDrawer(), onClick(e))} />)}
            </Fragment>
          ) : (
            <NavItem
              key={t.id}
              icon={t.icon}
              disabled
              label={
                <span className="tools__off">
                  {t.name} <small>준비 중</small>
                </span>
              }
            />
          ),
        )}
      </NavSection>
    </AppSidebar>
  );
}
