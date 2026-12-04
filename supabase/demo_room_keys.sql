-- Phone control for the demo: one row per saved key per room. Fictional demo data only.
-- Anyone with the public key can read and write rooms; the room code is not a secret. See the design spec, section 6.
create table if not exists public.demo_room_keys (
  room        text not null check (room ~ '^[a-z0-9]{8,32}$'),
  key         text not null check (char_length(key) <= 64),
  value       text check (value is null or octet_length(value) <= 65536),
  updated_by  text not null check (char_length(updated_by) <= 40),
  updated_at  timestamptz not null default now(),
  primary key (room, key)
);
alter table public.demo_room_keys enable row level security;
drop policy if exists demo_rw on public.demo_room_keys;
create policy demo_rw on public.demo_room_keys for all to anon using (true) with check (true);
grant select, insert, update on public.demo_room_keys to anon;
alter publication supabase_realtime add table public.demo_room_keys;
