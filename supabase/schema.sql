-- 영수증AI(Receipt Mate) 데이터베이스 설정
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여넣고 Run 을 누르세요. (여러 번 실행해도 안전합니다)

-- 1) 영수증 테이블 --------------------------------------------------------
create table if not exists public.receipts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  store_name      text not null,
  purchased_at    date not null,
  purchased_time  text,
  subtotal        bigint,
  vat             bigint,
  discount        bigint,
  total           bigint not null check (total >= 0),
  category        text not null default '기타',
  image_path      text,
  needs_review    boolean not null default false,
  uncertain_fields text[] not null default '{}',
  is_sample       boolean not null default false,
  created_at      timestamptz not null default now()
);

-- 중복 영수증 방지: 같은 사용자가 같은 상호·날짜·금액을 두 번 저장할 수 없습니다. (샘플은 제외)
create unique index if not exists receipts_dedupe
  on public.receipts (user_id, store_name, purchased_at, total)
  where is_sample = false;

create index if not exists receipts_user_date on public.receipts (user_id, purchased_at desc);

-- 2) 품목 테이블 ----------------------------------------------------------
create table if not exists public.receipt_items (
  id          uuid primary key default gen_random_uuid(),
  receipt_id  uuid not null references public.receipts(id) on delete cascade,
  name        text not null,
  quantity    numeric not null default 1,
  unit_price  bigint,
  amount      bigint,
  category    text
);

create index if not exists receipt_items_receipt on public.receipt_items (receipt_id);

-- 3) 행 단위 보안(RLS): 내 데이터는 나만 볼 수 있습니다 ------------------------
alter table public.receipts enable row level security;
alter table public.receipt_items enable row level security;

drop policy if exists "receipts_select_own" on public.receipts;
drop policy if exists "receipts_insert_own" on public.receipts;
drop policy if exists "receipts_update_own" on public.receipts;
drop policy if exists "receipts_delete_own" on public.receipts;

create policy "receipts_select_own" on public.receipts
  for select to authenticated using (user_id = auth.uid());
create policy "receipts_insert_own" on public.receipts
  for insert to authenticated with check (user_id = auth.uid());
create policy "receipts_update_own" on public.receipts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "receipts_delete_own" on public.receipts
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "items_select_own" on public.receipt_items;
drop policy if exists "items_insert_own" on public.receipt_items;
drop policy if exists "items_update_own" on public.receipt_items;
drop policy if exists "items_delete_own" on public.receipt_items;

create policy "items_select_own" on public.receipt_items
  for select to authenticated
  using (exists (select 1 from public.receipts r where r.id = receipt_id and r.user_id = auth.uid()));
create policy "items_insert_own" on public.receipt_items
  for insert to authenticated
  with check (exists (select 1 from public.receipts r where r.id = receipt_id and r.user_id = auth.uid()));
create policy "items_update_own" on public.receipt_items
  for update to authenticated
  using (exists (select 1 from public.receipts r where r.id = receipt_id and r.user_id = auth.uid()));
create policy "items_delete_own" on public.receipt_items
  for delete to authenticated
  using (exists (select 1 from public.receipts r where r.id = receipt_id and r.user_id = auth.uid()));

-- 4) 영수증 이미지 저장소 (비공개) -------------------------------------------
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

drop policy if exists "receipt_images_select_own" on storage.objects;
drop policy if exists "receipt_images_insert_own" on storage.objects;
drop policy if exists "receipt_images_delete_own" on storage.objects;

-- 파일 경로가 "내 사용자ID/파일명" 형태일 때만 접근할 수 있습니다.
create policy "receipt_images_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "receipt_images_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "receipt_images_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
