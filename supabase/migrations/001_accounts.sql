-- Counters FC: player accounts and match records.
create extension if not exists citext;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  game_name citext not null unique check (char_length(game_name) between 3 and 16 and game_name ~ '^[A-Za-z0-9_ ]+$'),
  avatar text not null default 'ananse' check (char_length(avatar) <= 20),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "Game names and avatars are public" on public.profiles for select using (true);
create policy "Players update their own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- a profile is made automatically when someone signs up
create or replace function public.handle_new_player() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, game_name, avatar)
  values (new.id, new.raw_user_meta_data->>'game_name', coalesce(nullif(new.raw_user_meta_data->>'avatar', ''), 'ananse'));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_player();

create table if not exists public.matches (
  id bigint generated always as identity primary key,
  host_id uuid not null references public.profiles(id) on delete cascade,
  guest_id uuid not null references public.profiles(id) on delete cascade,
  host_goals int not null check (host_goals between 0 and 99),
  guest_goals int not null check (guest_goals between 0 and 99),
  pens_host int check (pens_host between 0 and 99),
  pens_guest int check (pens_guest between 0 and 99),
  winner uuid references public.profiles(id),
  played_at timestamptz not null default now(),
  check (host_id <> guest_id),
  check (winner is null or winner = host_id or winner = guest_id)
);
create index if not exists matches_host_idx on public.matches (host_id, played_at desc);
create index if not exists matches_guest_idx on public.matches (guest_id, played_at desc);
alter table public.matches enable row level security;
create policy "Players see their own matches" on public.matches for select using (auth.uid() = host_id or auth.uid() = guest_id);
create policy "The host records the match" on public.matches for insert with check (auth.uid() = host_id);
