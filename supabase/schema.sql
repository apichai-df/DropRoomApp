-- DropRoom Supabase Table Schema
-- วิธีใช้: คัดลอก SQL นี้ไปวางใน Supabase Dashboard -> SQL Editor -> กด Run

create table if not exists public.droproom_items (
  id uuid primary key,
  room_code text not null,
  bangkok_date text not null,
  type text not null check (type in ('text', 'file')),
  text_content text,
  file_id text,
  filename text,
  size bigint,
  mime_type text,
  created_at timestamptz not null default now()
);

create index if not exists idx_droproom_room_date
  on public.droproom_items (room_code, bangkok_date, created_at desc);

-- ปิด RLS หรืออนุญาตเฉพาะ service_role (Next.js API Routes ใช้งานผ่าน SUPABASE_SERVICE_ROLE_KEY ฝั่ง server เท่านั้น)
alter table public.droproom_items enable row level security;
