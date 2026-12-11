-- Temporada RLCS de cada evento. Las temporadas cruzan de año (el Kick-Off de diciembre abre la
-- del año siguiente), así que se elige en el admin; los eventos existentes se rellenan con esa regla.
alter table public.pickem_events add column season integer;

update public.pickem_events
set season = extract(year from starts_on)::integer
  + case when extract(month from starts_on) >= 10 then 1 else 0 end;

alter table public.pickem_events
  alter column season set not null,
  add constraint pickem_events_season_check check (season between 2020 and 2100);

create index pickem_events_season_idx on public.pickem_events (season);

-- Suma de todos los eventos públicos de la temporada, con la IA como un jugador más.
create function public.pickem_season_leaderboard(p_season integer)
returns table (
  display_name text,
  avatar_url text,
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
  select ranked.display_name, ranked.avatar_url, ranked.is_ai, ranked.points, ranked.hits,
    ranked.picks
  from (
    select pr.discord_name as display_name, pr.avatar_url, false as is_ai,
      coalesce(sum(p.points), 0) as points,
      count(*) filter (where p.points > 0) as hits,
      count(*) as picks
    from public.pickem_predictions p
    join public.pickem_series s on s.id = p.series_id
    join public.pickem_events e on e.id = s.event_id
    join public.pickem_profiles pr on pr.user_id = p.user_id
    where e.season = p_season and e.status <> 'draft'
    group by p.user_id, pr.discord_name, pr.avatar_url

    union all

    select 'IA', null, true,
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

revoke all on function public.pickem_season_leaderboard(integer) from public;
grant execute on function public.pickem_season_leaderboard(integer) to anon, authenticated;
