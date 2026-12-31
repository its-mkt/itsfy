// 화면 주소 — <앞 경로>/<도구>/<메뉴>/ (예: its.itket.com/itsfy/pagefy/jobs/, 2026-12-31 사용자: 도구·메뉴별 경로)
// GitHub Pages 는 없는 경로를 404 로 답한다 → 빌드가 여기 적힌 메뉴마다 같은 index.html 을 하나씩 놓는다 (vite.config.ts). 메뉴를 더하면 여기에 먼저 적는다
export const PAGES = {
  pagefy: ['jobs', 'job', 'help', 'admin'],
  postfy: ['list', 'help', 'post'],
  notefy: ['list', 'help', 'note'],
} as const;
export type PageTool = keyof typeof PAGES;
export type PageOf<T extends PageTool> = (typeof PAGES)[T][number];

/** 도구·메뉴의 주소. page 를 비우면 도구 첫 화면 */
export const pageUrl = <T extends PageTool>(base: string, tool: T, page?: PageOf<T> | '') => `${base}${tool}/${page ? `${page}/` : ''}`;

/** 주소 경로 → 메뉴. 첫 화면이거나 모르는 메뉴면 빈 값 */
export function pageIn<T extends PageTool>(base: string, tool: T, pathname: string): PageOf<T> | '' {
  const head = `${base}${tool}/`;
  const p = pathname.startsWith(head) ? pathname.slice(head.length).replace(/\/(index\.html)?$/, '') : '';
  return (PAGES[tool] as readonly string[]).includes(p) ? (p as PageOf<T>) : '';
}
