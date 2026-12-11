-- Datos de Rocket League que el jugador añade a su perfil: el enlace a su perfil de RL Tracker
-- (solo se enlaza, no se leen datos de esa web) y el rango que declara en cada modo.
alter table public.profiles
  add column tracker_url text check (
    tracker_url is null
    or tracker_url ~ '^https://(rocketleague\.tracker\.network|tracker\.gg)/rocket-league/profile/[a-z]+/[^/?#[:space:]]{1,100}$'
  );

create table public.profile_ranks (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  playlist text not null check (playlist in ('1v1', '2v2', '3v3')),
  rank text not null check (rank in (
    'bronze_1', 'bronze_2', 'bronze_3',
    'silver_1', 'silver_2', 'silver_3',
    'gold_1', 'gold_2', 'gold_3',
    'platinum_1', 'platinum_2', 'platinum_3',
    'diamond_1', 'diamond_2', 'diamond_3',
    'champion_1', 'champion_2', 'champion_3',
    'grand_champion_1', 'grand_champion_2', 'grand_champion_3',
    'supersonic_legend'
  )),
  updated_at timestamptz not null default now(),
  primary key (user_id, playlist)
);

alter table public.profile_ranks enable row level security;

create policy "users read their own ranks" on public.profile_ranks
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "users add their own ranks" on public.profile_ranks
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "users update their own ranks" on public.profile_ranks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "users remove their own ranks" on public.profile_ranks
  for delete to authenticated using ((select auth.uid()) = user_id);

-- La cabecera pública del perfil incluye ahora el enlace a RL Tracker
drop function public.player_public_profile(text);

create function public.player_public_profile(p_public_id text)
returns table (display_name text, avatar_url text, created_at timestamptz, tracker_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select pr.display_name, pr.avatar_url, pr.created_at, pr.tracker_url
  from public.profiles pr
  where pr.public_id = p_public_id;
$$;

create function public.player_public_ranks(p_public_id text)
returns table (playlist text, rank text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.playlist, r.rank, r.updated_at
  from public.profile_ranks r
  join public.profiles pr on pr.user_id = r.user_id
  where pr.public_id = p_public_id
  order by r.playlist;
$$;

revoke all on function public.player_public_profile(text) from public;
revoke all on function public.player_public_ranks(text) from public;
grant execute on function public.player_public_profile(text) to anon, authenticated;
grant execute on function public.player_public_ranks(text) to anon, authenticated;
