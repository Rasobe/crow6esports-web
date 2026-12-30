-- Insignias de los jugadores. Las da la tarea «badges» del tick y nadie las escribe a mano: aquí solo
-- se guarda quién ha ganado cuál, cuándo y con qué.

create table public.player_badges (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  badge text not null check (
    badge in (
      'mvp', 'top_scorer', 'wall', 'oracle', 'hat_trick', 'black_box', 'bot_breaker', 'hatchling',
      'first_footprint'
    )
  ),
  -- Dónde la ganó: un torneo, unas predicciones o ninguno (Primera huella)
  tournament_id uuid references public.tournaments (id) on delete cascade,
  event_id uuid references public.pickem_events (id) on delete cascade,
  -- El equipo con el que jugaba
  team_name text,
  -- Los goles o la media de puntos con la que la ganó
  value integer check (value >= 0),
  awarded_at timestamptz not null default now()
);

-- Las del mejor se pueden ganar en varios torneos o predicciones; las demás, una sola vez
create unique index player_badges_tournament_key
  on public.player_badges (user_id, badge, tournament_id)
  where badge in ('mvp', 'top_scorer', 'wall');
create unique index player_badges_event_key on public.player_badges (user_id, badge, event_id)
  where badge = 'oracle';
create unique index player_badges_community_key on public.player_badges (user_id, badge)
  where badge not in ('mvp', 'top_scorer', 'wall', 'oracle');
create index player_badges_tournament_idx on public.player_badges (tournament_id);
create index player_badges_event_idx on public.player_badges (event_id);

-- Los torneos con todas sus insignias dadas: no se vuelven a mirar
create table public.tournament_badge_closings (
  tournament_id uuid primary key references public.tournaments (id) on delete cascade,
  closed_at timestamptz not null default now()
);

-- Sin políticas: solo el servidor (service role) escribe; lo público sale por las funciones de abajo
alter table public.player_badges enable row level security;
alter table public.tournament_badge_closings enable row level security;
revoke all on public.player_badges from anon, authenticated;
revoke all on public.tournament_badge_closings from anon, authenticated;

-- La que enseña junto a su nombre: null es la mejor que tenga y 'none', ninguna. La elige el jugador,
-- así que al pintarla se comprueba siempre que la ha ganado
alter table public.profiles
  add column featured_badge text check (
    featured_badge in (
      'none', 'mvp', 'top_scorer', 'wall', 'oracle', 'hat_trick', 'black_box', 'bot_breaker', 'hatchling',
      'first_footprint'
    )
  );

-- Da las insignias de un torneo; con p_close ya no se vuelve a mirar. Repetirla no cambia nada
create function public.award_tournament_badges(p_tournament_id uuid, p_awards jsonb, p_close boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.player_badges (user_id, badge, tournament_id, team_name, value)
  select p.user_id, a.badge, p_tournament_id, a.team_name, a.value
  from jsonb_to_recordset(p_awards) as a(public_id text, badge text, team_name text, value integer)
  join public.profiles p on p.public_id = a.public_id
  on conflict do nothing;
  get diagnostics v_count = row_count;
  if p_close then
    insert into public.tournament_badge_closings (tournament_id) values (p_tournament_id)
    on conflict do nothing;
  end if;
  return v_count;
end;
$$;

-- Las que no dependen de un torneo: Primera huella (las 100 primeras cuentas), Rompebots (acabar unas
-- predicciones con más puntos que la IA) y Oráculo (quedar el primero, IA incluida; un empate a puntos
-- y aciertos se comparte)
create function public.award_account_badges()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first integer;
  v_bots integer;
  v_oracles integer;
begin
  insert into public.player_badges (user_id, badge)
  select p.user_id, 'first_footprint'
  from public.profiles p
  where not exists (
    select 1 from public.player_badges b
    where b.user_id = p.user_id and b.badge = 'first_footprint'
  )
  order by p.created_at, p.user_id
  limit greatest(
    0, 100 - (select count(*) from public.player_badges where badge = 'first_footprint')
  )
  on conflict do nothing;
  get diagnostics v_first = row_count;

  insert into public.player_badges (user_id, badge, event_id)
  select distinct on (p.user_id) p.user_id, 'bot_breaker', e.id
  from public.pickem_events e
  cross join lateral public.pickem_leaderboard(e.id) l
  join public.profiles p on p.public_id = l.public_id
  where e.status = 'finished'
    and not l.is_ai
    and l.points > (select ai.points from public.pickem_leaderboard(e.id) ai where ai.is_ai)
    and not exists (
      select 1 from public.player_badges b where b.user_id = p.user_id and b.badge = 'bot_breaker'
    )
  order by p.user_id, e.starts_on
  on conflict do nothing;
  get diagnostics v_bots = row_count;

  insert into public.player_badges (user_id, badge, event_id)
  select p.user_id, 'oracle', e.id
  from public.pickem_events e
  cross join lateral (
    select b.*, rank() over (order by b.points desc, b.hits desc) as place
    from public.pickem_leaderboard(e.id) b
  ) l
  join public.profiles p on p.public_id = l.public_id
  where e.status = 'finished' and not l.is_ai and l.place = 1 and l.points > 0
  on conflict do nothing;
  get diagnostics v_oracles = row_count;
  return v_first + v_bots + v_oracles;
end;
$$;

-- Las de un jugador, con dónde ganó cada una. Las de un torneo privado no salen
create function public.player_public_badges(p_public_id text)
returns table (
  badge text,
  awarded_at timestamptz,
  value integer,
  team_name text,
  tournament_slug text,
  tournament_name text,
  event_slug text,
  event_name text,
  featured text
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.badge, b.awarded_at, b.value, b.team_name, t.slug, t.name, e.slug, e.name,
    p.featured_badge
  from public.profiles p
  join public.player_badges b on b.user_id = p.user_id
  left join public.tournaments t on t.id = b.tournament_id
  left join public.pickem_events e on e.id = b.event_id
  where p.public_id = p_public_id and not coalesce(t.is_private, false)
  order by b.awarded_at desc, b.id desc;
$$;

-- Las de todos, para el listado de la comunidad
create function public.player_directory_badges()
returns table (public_id text, featured text, badges text[])
language sql
stable
security definer
set search_path = ''
as $$
  select p.public_id, p.featured_badge, array_agg(distinct b.badge)
  from public.profiles p
  join public.player_badges b on b.user_id = p.user_id
  left join public.tournaments t on t.id = b.tournament_id
  where not coalesce(t.is_private, false)
  group by p.user_id, p.public_id, p.featured_badge;
$$;

revoke all on function public.award_tournament_badges(uuid, jsonb, boolean)
  from public, anon, authenticated;
revoke all on function public.award_account_badges() from public, anon, authenticated;
revoke all on function public.player_public_badges(text) from public;
revoke all on function public.player_directory_badges() from public;
grant execute on function public.award_tournament_badges(uuid, jsonb, boolean) to service_role;
grant execute on function public.award_account_badges() to service_role;
grant execute on function public.player_public_badges(text) to anon, authenticated, service_role;
grant execute on function public.player_directory_badges() to anon, authenticated, service_role;
