-- Orbit & Chaos Lab: Supabase Schema Migration
-- Run this in the Supabase SQL Editor to enable cloud Save & Share + Community Builds.

create extension if not exists pgcrypto;

create table if not exists public.sandboxes (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Untitled Sandbox',
  mode text not null check (mode in ('nbody', 'pendulum')),
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);

-- Indexes for fast recent-builds feed and mode filtering
create index if not exists sandboxes_created_at_idx
  on public.sandboxes (created_at desc);

create index if not exists sandboxes_mode_created_at_idx
  on public.sandboxes (mode, created_at desc);

-- Enable Row Level Security
alter table public.sandboxes enable row level security;

-- Public read access for shared links & community browser
drop policy if exists "Public read sandboxes" on public.sandboxes;
create policy "Public read sandboxes"
  on public.sandboxes
  for select
  to anon, authenticated
  using (true);

-- Anonymous insert access so anyone can share a build
drop policy if exists "Anonymous insert sandboxes" on public.sandboxes;
create policy "Anonymous insert sandboxes"
  on public.sandboxes
  for insert
  to anon, authenticated
  with check (
    char_length(title) <= 100
    and mode in ('nbody', 'pendulum')
    and jsonb_typeof(snapshot) = 'object'
  );

-- ---------------------------------------------------------------------------
-- Global leaderboard for Chaos Score (60-second rounds and the daily challenge)
-- ---------------------------------------------------------------------------
create table if not exists public.scores (
  id uuid primary key default gen_random_uuid(),
  player_name text not null check (char_length(player_name) between 1 and 20),
  score integer not null check (score between 0 and 200000),
  mode text not null check (mode in ('round', 'daily')),
  preset_id text not null check (char_length(preset_id) between 1 and 40),
  daily_key text check (daily_key is null or daily_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  rank text not null check (rank in ('Bronze', 'Silver', 'Gold', 'Cosmic')),
  biggest_impact double precision not null default 0 check (biggest_impact >= 0 and biggest_impact < 1e12),
  created_at timestamptz not null default now(),
  constraint scores_daily_key_matches_mode check ((mode = 'daily') = (daily_key is not null))
);

create index if not exists scores_board_idx
  on public.scores (mode, daily_key, score desc);

alter table public.scores enable row level security;

drop policy if exists "Public read scores" on public.scores;
create policy "Public read scores"
  on public.scores
  for select
  to anon, authenticated
  using (true);

-- Anyone can submit a score, but obviously invalid rows are rejected:
-- the column checks above cap the score, and a daily score must be for today's (UTC) date.
-- There are no update or delete policies, so submitted rows are immutable from the client.
drop policy if exists "Anonymous insert scores" on public.scores;
create policy "Anonymous insert scores"
  on public.scores
  for insert
  to anon, authenticated
  with check (
    mode = 'round'
    or daily_key = to_char((now() at time zone 'utc')::date, 'YYYY-MM-DD')
  );
