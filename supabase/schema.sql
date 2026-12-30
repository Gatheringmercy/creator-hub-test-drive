-- Outlaw Gospels Live — Supabase schema (free tier)
-- Run once in Supabase Dashboard > SQL Editor. No keys in this file.
create extension if not exists pgcrypto;

create table if not exists public.hosts (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  display_name text not null,
  show_name text not null default 'Midnight Outlaw Gospels',
  house_rules text not null default 'No violent content. No racial, sexist, or derogatory talk toward women. Cussing kept natural/controlled. Be cool to everyone. No doxxing.',
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid references public.hosts(id) on delete cascade,
  slug text unique not null,
  mode text not null default 'music' check (mode in ('music','selling','panel','custom')),
  status text not null default 'live' check (status in ('live','brb','ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

create table if not exists public.song_queue (
  id uuid primary key default gen_random_uuid(),
  session_slug text not null default 'midnight-outlaw-gospels',
  artist_name text not null,
  title text not null,
  link_notes text default '',
  tier text not null default 'free' check (tier in ('free','bandit_boost','throne')),
  status text not null default 'up_next' check (status in ('now_playing','up_next','played','skipped','pending_payment')),
  submission_code text unique not null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists song_queue_order_idx on public.song_queue(session_slug,status,tier,paid_at,created_at);

create table if not exists public.cohost_queue (
  id uuid primary key default gen_random_uuid(),
  session_slug text not null default 'midnight-outlaw-gospels',
  name text not null,
  role text not null default 'waiting' check (role in ('cohost','guest','on_mic','waiting')),
  status text not null default 'waiting',
  created_at timestamptz not null default now()
);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  session_slug text not null default 'midnight-outlaw-gospels',
  song_queue_id uuid references public.song_queue(id) on delete set null,
  voter_name text default '',
  score int not null check (score in (0,6,8,10)),
  label text not null check (label in ('crown_it','fire','smooth','next_pass')),
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  session_slug text not null default 'midnight-outlaw-gospels',
  song_queue_id uuid references public.song_queue(id) on delete set null,
  payer_name text default '',
  kind text not null check (kind in ('tip','bandit_boost','throne','velvet_rose','gold_mic','outlaw_salute')),
  amount_cents int not null default 0,
  currency text not null default 'usd',
  provider text not null default 'manual' check (provider in ('stripe','square','manual')),
  provider_event_id text unique,
  provider_payment_id text,
  status text not null default 'pending' check (status in ('pending','confirmed','failed','refunded')),
  submission_code text,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create table if not exists public.top5_leaderboard (
  id uuid primary key default gen_random_uuid(),
  session_slug text not null default 'midnight-outlaw-gospels',
  name text not null,
  points int not null default 0,
  badge text default '',
  latest_action text default '',
  updated_at timestamptz not null default now(),
  unique(session_slug,name)
);

alter table public.hosts enable row level security;
alter table public.sessions enable row level security;
alter table public.song_queue enable row level security;
alter table public.cohost_queue enable row level security;
alter table public.votes enable row level security;
alter table public.payments enable row level security;
alter table public.top5_leaderboard enable row level security;

-- Public read for backdrop/control display. Writes go through Vercel API with service_role (bypasses RLS).
do $$ begin
  create policy "public read song_queue" on public.song_queue for select using (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "public read cohost_queue" on public.cohost_queue for select using (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "public read votes" on public.votes for select using (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "public read top5" on public.top5_leaderboard for select using (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "public insert votes" on public.votes for insert with check (score in (0,6,8,10));
exception when duplicate_object then null; end $$;
-- payments/hosts/sessions: no anon policy = service_role only.

-- GRANTs (RLS policies above still apply to anon/authenticated; service_role bypasses RLS)
grant usage on schema public to anon, authenticated, service_role;
grant select on public.song_queue, public.cohost_queue, public.votes, public.top5_leaderboard to anon, authenticated;
grant insert on public.votes to anon, authenticated;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

insert into public.hosts(slug,display_name) values ('mercy','Mercy') on conflict (slug) do nothing;
insert into public.sessions(slug) values ('midnight-outlaw-gospels') on conflict (slug) do nothing;

-- Realtime (ignore error if already added)
do $$ begin
  alter publication supabase_realtime add table public.song_queue;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.cohost_queue;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.votes;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.top5_leaderboard;
exception when duplicate_object then null; end $$;

-- ===== 2026-12-30: Host side-chat / whisper + block/mute + Send Thanks =====
-- Idempotent: safe to re-run the whole file in Supabase SQL Editor.
alter table public.sessions add column if not exists side_chat_mode text not null default 'host_only'
  check (side_chat_mode in ('host_only','anyone','off'));

create table if not exists public.side_chats (
  id uuid primary key default gen_random_uuid(),
  session_slug text not null default 'midnight-outlaw-gospels',
  viewer_name text not null,
  name_key text not null,
  submission_code text,
  status text not null default 'requested' check (status in ('requested','open','declined','closed','blocked')),
  initiated_by text not null default 'host' check (initiated_by in ('host','viewer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(session_slug, name_key)
);
create table if not exists public.side_chat_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.side_chats(id) on delete cascade,
  session_slug text not null default 'midnight-outlaw-gospels',
  sender text not null check (sender in ('host','viewer')),
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists side_chat_messages_chat_idx on public.side_chat_messages(chat_id, created_at);
create table if not exists public.blocked_viewers (
  id uuid primary key default gen_random_uuid(),
  session_slug text not null default 'midnight-outlaw-gospels',
  viewer_name text not null,
  name_key text not null,
  submission_code text,
  blocked boolean not null default true,
  muted boolean not null default false,
  reason text default '',
  created_at timestamptz not null default now(),
  unique(session_slug, name_key)
);
create table if not exists public.thanks_events (
  id uuid primary key default gen_random_uuid(),
  session_slug text not null default 'midnight-outlaw-gospels',
  viewer_name text not null,
  kind text not null default 'custom' check (kind in ('velvet_rose','gold_mic','crown_salute','custom')),
  note text default '',
  created_at timestamptz not null default now()
);
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  session_slug text not null default 'midnight-outlaw-gospels',
  action text not null,
  viewer_name text default '',
  detail text default '',
  created_at timestamptz not null default now()
);
alter table public.side_chats enable row level security;
alter table public.side_chat_messages enable row level security;
alter table public.blocked_viewers enable row level security;
alter table public.thanks_events enable row level security;
alter table public.audit_log enable row level security;
-- No anon policies on whisper/block/audit: all access via Vercel API (service_role).
-- Thanks are public-read so the Backdrop can show "Host thanked Sarah!".
do $$ begin
  create policy "public read thanks" on public.thanks_events for select using (true);
exception when duplicate_object then null; end $$;
grant select on public.thanks_events to anon, authenticated;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
do $$ begin alter publication supabase_realtime add table public.side_chats; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.side_chat_messages; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.blocked_viewers; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.thanks_events; exception when duplicate_object then null; end $$;
