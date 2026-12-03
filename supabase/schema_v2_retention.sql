-- 월별 요약 보관 테이블 (개인정보 최소화: 상세 삭제 후 요약만 보관)
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여넣고 Run 을 누르세요. (여러 번 실행해도 안전합니다)
-- 기존 receipts / receipt_items / 스토리지 정책은 건드리지 않습니다.

create table if not exists public.monthly_summaries (
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month          text not null check (month ~ '^[0-9]{4}-[0-9]{2}$'),   -- 예: '2026-09'
  receipt_count  integer not null default 0,
  total          bigint  not null default 0,
  by_category    jsonb   not null default '[]',   -- [{name,total_won,count}, ...] 금액 내림차순
  top_stores     jsonb   not null default '[]',   -- 상위 10
  top_items      jsonb   not null default '[]',   -- 상위 10
  summarized_at  timestamptz not null default now(),
  primary key (user_id, month)
);

alter table public.monthly_summaries enable row level security;

drop policy if exists "summaries_select_own" on public.monthly_summaries;
drop policy if exists "summaries_delete_own" on public.monthly_summaries;

-- 본인 것만 조회·삭제 가능. insert/update 정책은 일부러 만들지 않음
-- (요약은 서버 함수(service_role)만 쓸 수 있어 사용자가 조작할 수 없음)
create policy "summaries_select_own" on public.monthly_summaries
  for select to authenticated using (user_id = auth.uid());
create policy "summaries_delete_own" on public.monthly_summaries
  for delete to authenticated using (user_id = auth.uid());

grant select, delete on public.monthly_summaries to authenticated;
