
-- Jelly Cola Party Database
-- Run this entire file in the Supabase SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  host_token text not null,
  status text not null default 'lobby',
  game text,
  game_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  name text not null,
  session_token text not null,
  score integer not null default 0,
  is_host boolean not null default false,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (room_id, session_token)
);

create index if not exists players_room_id_idx
  on public.players(room_id);

create index if not exists rooms_code_idx
  on public.rooms(code);

-- Enable row-level security. The backend uses the server-only secret key.
alter table public.rooms enable row level security;
alter table public.players enable row level security;
