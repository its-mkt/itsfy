-- Notefy(녹음 → 문서) 사용 기록 — pagefy_runs.action 에 'note-doc'(정리)·'note-review'(보고서 검토)를 더한다. 글은 저장하지 않으므로 새 표는 없다.
-- 반영 순서: 이 파일 → 함수 pagefy·postfy·notefy → 화면. 먼저 실행하지 않으면 Notefy 비용이 월 사용액에 잡히지 않는다.
alter table public.pagefy_runs drop constraint if exists pagefy_runs_action_check;
alter table public.pagefy_runs add constraint pagefy_runs_action_check
  check (action in ('plan', 'section', 'review', 'post-facts', 'post-main', 'post-social', 'post-revise', 'note-doc', 'note-review'));
