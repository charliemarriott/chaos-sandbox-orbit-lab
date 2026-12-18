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
