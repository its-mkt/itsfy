-- Postfy 글 저장 (2단계) — 아직 적용하지 않음
-- 적용: Supabase 프로젝트 ad-insight DB(tqxljgmygvanysqnhiar) 에 이 파일 그대로 (MCP apply_migration 이름 postfy)
-- 순서: 이 파일 → 함수 postfy 배포 → 화면. 함수를 먼저 올리면 비용이 기록되지 않아 월 상한에서 빠진다
--
-- 승인된 사용자 전체가 함께 보는 글이라, 화면(anon·authenticated)은 직접 못 읽고 함수 postfy 가 service_role 로만 읽고 쓴다
-- (권한 판정은 함수가 광고 인사이트 whoami 로 한다). 고객사 실명·연락처는 넣지 않는다 (브라우저에서 가린 글만 온다)
create table if not exists public.postfy_posts (
  id          uuid primary key,
  type        text not null check (type in ('case', 'supply', 'tech', 'product', 'landing', 'monthly', 'event', 'newsletter', 'promo')),
  label       text not null check (char_length(label) between 1 and 120),
  status      text not null default 'draft' check (status in ('draft', 'facts', 'generated', 'review', 'approved', 'published')),
  planned_on  date,                                  -- 게시 예정일 (4단계)
  requested   boolean not null default false,        -- 부서 요청·지정 일정 (4단계)
  published   jsonb not null default '{}'::jsonb,    -- 채널별 게시한 주소
  data        jsonb not null,                        -- 나머지 값 (shared/post.ts Post)
  created_by  text not null,
  updated_by  text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),    -- 저장할 때 읽었던 값과 비교해 동시 수정을 막는다
  deleted_at  timestamptz,                           -- 휴지통 (30일 뒤 함수가 영구 삭제)
  constraint postfy_posts_data_size check (pg_column_size(data) < 1000000)
);
create index if not exists postfy_posts_list on public.postfy_posts (updated_at desc) where deleted_at is null;
create index if not exists postfy_posts_trash on public.postfy_posts (deleted_at) where deleted_at is not null;
create index if not exists postfy_posts_plan on public.postfy_posts (planned_on) where deleted_at is null;

alter table public.postfy_posts enable row level security;
revoke all on public.postfy_posts from anon, authenticated;
grant select, insert, update, delete on public.postfy_posts to service_role;

-- 비용은 Pagefy 와 같은 표에 (월 상한을 함께 쓴다)
alter table public.pagefy_runs drop constraint if exists pagefy_runs_action_check;
alter table public.pagefy_runs add constraint pagefy_runs_action_check
  check (action in ('plan', 'section', 'review', 'post-facts', 'post-main', 'post-social', 'post-revise'));
