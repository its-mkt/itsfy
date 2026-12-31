import { FileText, Images, Mail, Mic, PanelsTopLeft, PenLine, type LucideIcon } from 'lucide-react';
import { PAGES, type PageOf, type PageTool, pageIn, pageUrl } from '../../shared/pages';

export type ToolId = 'pagefy' | 'postfy' | 'docfy' | 'mailfy' | 'bannerfy' | 'notefy';

/** itsfy 안의 변환 도구 — 왼쪽 사이드바 목록. 도구를 열 때 ready 를 true 로 바꾸고 주소(href)를 넣는다 */
export interface Tool {
  id: ToolId;
  name: string;
  icon: LucideIcon;
  /** false = 준비 중 (누를 수 없게 흐리게) */
  ready: boolean;
  /** 도구 주소 (다른 도구에서 넘어올 때) */
  href?: string;
}

/** 도구·메뉴 주소 (shared/pages.ts) */
export const urlOf = <T extends PageTool>(tool: T, page?: PageOf<T> | '') => pageUrl(import.meta.env.BASE_URL, tool, page);
/** 지금 주소의 메뉴 — 첫 화면이면 빈 값 */
export const pageNow = <T extends PageTool>(tool: T) => pageIn(import.meta.env.BASE_URL, tool, window.location.pathname);

/** 지금 주소의 도구 */
export const toolNow = (): PageTool =>
  (Object.keys(PAGES) as PageTool[]).find((t) => window.location.pathname.startsWith(urlOf(t))) ?? 'pagefy';

export const TOOLS: Tool[] = [
  { id: 'pagefy', name: 'Pagefy', icon: PanelsTopLeft, ready: true, href: urlOf('pagefy') },
  { id: 'postfy', name: 'Postfy', icon: PenLine, ready: true, href: urlOf('postfy') },
  { id: 'notefy', name: 'Notefy', icon: Mic, ready: true, href: urlOf('notefy') },
  { id: 'docfy', name: 'Docfy', icon: FileText, ready: false },
  { id: 'mailfy', name: 'Mailfy', icon: Mail, ready: false },
  { id: 'bannerfy', name: 'Bannerfy', icon: Images, ready: false },
];
