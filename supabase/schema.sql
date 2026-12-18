-- DropRoom Supabase Table Schema (v2)
-- วิธีใช้: คัดลอก SQL นี้ไปวางใน Supabase Dashboard -> SQL Editor -> กด Run

create table if not exists public.droproom_items (
  id uuid primary key,
  room_code text not null,
  bangkok_date text not null,
  type text not null check (type in ('text', 'file')),
  sender_name text,
  title text,
  description text,
  text_content text,
  file_id text,
  filename text,
  size bigint,
  mime_type text,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

-- กรณีสร้างตารางเวอร์ชันเก่าไว้แล้ว ให้รันคำสั่งนี้เพื่อเพิ่มคอลัมน์ใหม่:
alter table public.droproom_items add column if not exists sender_name text;
alter table public.droproom_items add column if not exists title text;
alter table public.droproom_items add column if not exists description text;
alter table public.droproom_items add column if not exists pinned boolean not null default false;

create index if not exists idx_droproom_room_date
  on public.droproom_items (room_code, bangkok_date, created_at desc);

-- เปิด RLS (Next.js API Routes ใช้งานผ่าน SUPABASE_SERVICE_ROLE_KEY ฝั่ง server)
alter table public.droproom_items enable row level security;
