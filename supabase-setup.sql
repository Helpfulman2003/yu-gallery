-- Chạy script này trong Supabase -> SQL Editor
-- Khách vãng lai chỉ được XEM ảnh. Chỉ tài khoản đã đăng nhập (authenticated) mới được THÊM / XOÁ ảnh.

-- 1. Tạo bảng lưu metadata ảnh
create table if not exists public.egg_images (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  src text not null,
  storage_path text,
  created_at timestamptz not null default now()
);

alter table public.egg_images enable row level security;

-- Cấp quyền ở mức schema & table
grant usage on schema public to anon, authenticated;
revoke insert, update, delete on public.egg_images from anon;
grant select on public.egg_images to anon;
grant select, insert, delete on public.egg_images to authenticated;

-- Xoá policy cũ (nếu có)
drop policy if exists "Allow public read egg_images" on public.egg_images;
drop policy if exists "Allow public insert egg_images" on public.egg_images;
drop policy if exists "Allow public delete egg_images" on public.egg_images;
drop policy if exists "Allow authenticated insert egg_images" on public.egg_images;
drop policy if exists "Allow authenticated delete egg_images" on public.egg_images;

-- Ai cũng xem được ảnh
create policy "Allow public read egg_images"
  on public.egg_images for select
  to anon, authenticated
  using (true);

-- Chỉ user đã đăng nhập mới thêm / xoá được
create policy "Allow authenticated insert egg_images"
  on public.egg_images for insert
  to authenticated
  with check (true);

create policy "Allow authenticated delete egg_images"
  on public.egg_images for delete
  to authenticated
  using (true);

-- 2. Tạo Storage bucket công khai để xem ảnh, nhưng chỉ user đăng nhập mới upload / xoá được
insert into storage.buckets (id, name, public)
values ('egg-gallery', 'egg-gallery', true)
on conflict (id) do nothing;

drop policy if exists "Allow public read egg-gallery" on storage.objects;
drop policy if exists "Allow public upload egg-gallery" on storage.objects;
drop policy if exists "Allow public delete egg-gallery" on storage.objects;
drop policy if exists "Allow authenticated upload egg-gallery" on storage.objects;
drop policy if exists "Allow authenticated delete egg-gallery" on storage.objects;

create policy "Allow public read egg-gallery"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'egg-gallery');

create policy "Allow authenticated upload egg-gallery"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'egg-gallery');

create policy "Allow authenticated delete egg-gallery"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'egg-gallery');
