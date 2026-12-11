-- Perfil público del jugador. La URL usa un identificador corto propio: el id de la cuenta
-- no sale nunca de la base de datos. El default se evalúa por fila, así que cada perfil
-- existente recibe el suyo.
alter table public.pickem_profiles
  add column public_id text not null unique
    default substr(md5(gen_random_uuid()::text), 1, 10)
    check (public_id ~ '^[a-z0-9]{6,32}$');

-- Los rankings devuelven ahora el identificador para enlazar cada nombre con su perfil
drop function public.pickem_leaderboard(uuid);
drop function public.pickem_season_leaderboard(integer);

create function public.pickem_leaderboard(p_event_id uuid)
returns table (
  display_name text,
  avatar_url text,
  public_id text,
  is_ai boolean,
  points bigint,
  hits bigint,
  picks bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select ranked.display_name, ranked.avatar_url, ranked.public_id, ranked.is_ai, ranked.points,
    ranked.hits, ranked.picks
  from (
    select pr.discord_name as display_name, pr.avatar_url, pr.public_id, false as is_ai,
      coalesce(sum(p.points), 0) as points,
      count(*) filter (where p.points > 0) as hits,
      count(*) as picks
    from public.pickem_predictions p
    join public.pickem_series s on s.id = p.series_id
    join public.pickem_profiles pr on pr.user_id = p.user_id
    where s.event_id = p_event_id
    group by p.user_id, pr.discord_name, pr.avatar_url, pr.public_id

    union all

    select 'IA', null, null, true,
      coalesce(sum(a.points), 0),
      count(*) filter (where a.points > 0),
      count(*)
    from public.pickem_ai_predictions a
    join public.pickem_series s on s.id = a.series_id
    where s.event_id = p_event_id
    having count(*) > 0
  ) ranked
  where public.pickem_event_is_public(p_event_id)
  order by ranked.points desc, ranked.hits desc, ranked.display_name;
$$;

create function public.pickem_season_leaderboard(p_season integer)
returns table (
  display_name text,
  avatar_url text,
  public_id text,
  is_ai boolean,
  points bigint,
  hits bigint,
  picks bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select ranked.display_name, ranked.avatar_url, ranked.public_id, ranked.is_ai, ranked.points,
    ranked.hits, ranked.picks
  from (
    select pr.discord_name as display_name, pr.avatar_url, pr.public_id, false as is_ai,
      coalesce(sum(p.points), 0) as points,
      count(*) filter (where p.points > 0) as hits,
      count(*) as picks
    from public.pickem_predictions p
    join public.pickem_series s on s.id = p.series_id
    join public.pickem_events e on e.id = s.event_id
    join public.pickem_profiles pr on pr.user_id = p.user_id
    where e.season = p_season and e.status <> 'draft'
    group by p.user_id, pr.discord_name, pr.avatar_url, pr.public_id

    union all

    select 'IA', null, null, true,
      coalesce(sum(a.points), 0),
      count(*) filter (where a.points > 0),
      count(*)
    from public.pickem_ai_predictions a
    join public.pickem_series s on s.id = a.series_id
    join public.pickem_events e on e.id = s.event_id
    where e.season = p_season and e.status <> 'draft'
    having count(*) > 0
  ) ranked
  order by ranked.points desc, ranked.hits desc, ranked.display_name;
$$;

-- Un resultado por evento público en el que ha jugado: los totales, nunca las predicciones
-- concretas. El puesto es entre jugadores (sin la IA), con empates compartidos.
create function public.pickem_player_history(p_public_id text)
returns table (
  display_name text,
  avatar_url text,
  event_slug text,
  event_name text,
  season integer,
  starts_on date,
  status text,
  points bigint,
  hits bigint,
  decided bigint,
  rank bigint,
  players bigint,
  ai_points bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with totals as (
    select s.event_id, p.user_id,
      coalesce(sum(p.points), 0) as points,
      count(*) filter (where p.points > 0) as hits,
      count(p.points) as decided
    from public.pickem_predictions p
    join public.pickem_series s on s.id = p.series_id
    join public.pickem_events e on e.id = s.event_id
    join public.pickem_profiles pr on pr.user_id = p.user_id
    where e.status <> 'draft'
    group by s.event_id, p.user_id
  ),
  ranked as (
    select totals.*,
      rank() over (partition by event_id order by points desc, hits desc) as rank,
      count(*) over (partition by event_id) as players
    from totals
  ),
  ai as (
    select s.event_id, coalesce(sum(a.points), 0) as points
    from public.pickem_ai_predictions a
    join public.pickem_series s on s.id = a.series_id
    group by s.event_id
  )
  select pr.discord_name, pr.avatar_url, e.slug, e.name, e.season, e.starts_on, e.status,
    r.points, r.hits, r.decided, r.rank, r.players, ai.points
  from public.pickem_profiles pr
  join ranked r on r.user_id = pr.user_id
  join public.pickem_events e on e.id = r.event_id
  left join ai on ai.event_id = r.event_id
  where pr.public_id = p_public_id
  order by e.starts_on desc;
$$;

revoke all on function public.pickem_leaderboard(uuid) from public;
revoke all on function public.pickem_season_leaderboard(integer) from public;
revoke all on function public.pickem_player_history(text) from public;
grant execute on function public.pickem_leaderboard(uuid) to anon, authenticated;
grant execute on function public.pickem_season_leaderboard(integer) to anon, authenticated;
grant execute on function public.pickem_player_history(text) to anon, authenticated;
