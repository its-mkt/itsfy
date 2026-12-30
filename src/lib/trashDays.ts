// 휴지통 보관 기간 계산 (화면·저장 코드 공용)
/** 휴지통 보관 기간 (일) — 지나면 자동으로 영구 삭제 (2026-12-30 사용자) */
export const TRASH_DAYS = 30;
/** 남은 날이 이만큼 이하면 「곧 삭제」로 알린다 */
export const TRASH_SOON_DAYS = 7;
/** 자동 삭제를 알리기 시작한 날 — 그 전에 휴지통에 넣은 작업은 이날부터 30일을 센다 (안내 없이 지우지 않게) */
export const TRASH_FROM = Date.parse('2026-12-30T00:00:00+09:00');

const DAY = 86_400_000;

/** 자동 삭제까지 남은 날 (0 = 지울 때가 됨). 지운 때를 모르면 지우지 않는다 */
export const daysLeft = (deletedAt: number | undefined, now = Date.now()) =>
  deletedAt ? Math.max(0, Math.ceil((Math.max(deletedAt, TRASH_FROM) + TRASH_DAYS * DAY - now) / DAY)) : TRASH_DAYS;

/** 남은 날이 days 이하인 작업의 「지운 때」 상한. 아직 그런 작업이 있을 수 없으면 null */
export function trashCutoff(days: number, now = Date.now()): number | null {
  const at = now - (TRASH_DAYS - days) * DAY;
  return at >= TRASH_FROM ? at : null;
}
