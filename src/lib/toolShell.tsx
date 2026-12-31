import { createContext, useContext, useEffect, useRef } from 'react';
import type { PageTool } from '../../shared/pages';

/**
 * 도구(Pagefy·Postfy·Notefy)를 새로고침 없이 바꾸는 틀 (Root.tsx) — 받아쓰기처럼 브라우저 안에서 도는 일이 다른 도구로 가도 이어지게 (2026-12-31 사용자).
 * 떠날 때 하던 일이 있는 도구만 숨긴 채 남기고, 나머지는 닫는다 (다시 열면 첫 화면부터)
 */
export interface Work {
  /** 지금 떠나면 잃는 일이 있는지 */
  busy: () => boolean;
  /** 남겨 둔 도구로 돌아올 때 열 주소 */
  back: () => string;
}
export interface Shell {
  /** 지금 보이는 도구 */
  at: PageTool;
  /** 도구 열기 — 남겨 둔 도구면 하던 화면으로 */
  open: (tool: PageTool) => void;
  /** 숨긴 채 남아 있는 도구와 사이드바에 보일 상태 (작업 중 · 확인 필요 · 저장 안 됨 · 끝남) */
  kept: Partial<Record<PageTool, string>>;
  report: (tool: PageTool, work: Work | null) => void;
  setState: (tool: PageTool, state: string) => void;
}
export const ShellContext = createContext<Shell | null>(null);
export const useShell = () => useContext(ShellContext)!;

/** 도구가 하는 일을 틀에 알린다. state = 다른 도구를 보는 동안 사이드바에 보일 말 (할 일이 없으면 '') */
export function useToolWork(tool: PageTool, state: '' | '작업 중' | '확인 필요' | '저장 안 됨', work: Work) {
  const { report, setState } = useShell();
  const latest = useRef(work);
  latest.current = work;
  useEffect(() => {
    report(tool, { busy: () => latest.current.busy(), back: () => latest.current.back() });
    return () => report(tool, null);
  }, [tool, report]);
  useEffect(() => {
    setState(tool, state);
    return () => setState(tool, '');
  }, [tool, state, setState]);
}
