-- Historial de torneos con puesto y balance: hace falta la inscripción para buscar sus partidos.
-- Cambia lo que devuelve player_tournaments, así que se vuelve a crear.
drop function if exists public.player_tournaments(text);

create function public.player_tournaments(p_public_id text)
returns table (
  slug text,
  name text,
  mode text,
  tournament_status text,
  starts_at timestamptz,
  entry_id uuid,
  entry_name text,
  is_starter boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.slug, t.name, t.mode, t.status, t.starts_at, e.id, e.name, p.is_starter
  from public.profiles pr
  join public.tournament_entry_players p on p.user_id = pr.user_id
  join public.tournament_entries e on e.id = p.entry_id
  join public.tournaments t on t.id = e.tournament_id
  where pr.public_id = p_public_id
    and not t.is_private
    and t.status in ('live', 'finished')
    and e.status = 'accepted'
    and e.checked_in_at is not null
  order by t.starts_at desc;
$$;

revoke all on function public.player_tournaments(text) from public;
grant execute on function public.player_tournaments(text) to anon, authenticated;

-- Los torneos públicos ya empezados en los que ha jugado un equipo
create function public.team_tournaments(p_team_id uuid)
returns table (
  slug text,
  name text,
  mode text,
  tournament_status text,
  starts_at timestamptz,
  entry_id uuid,
  entry_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.slug, t.name, t.mode, t.status, t.starts_at, e.id, e.name
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  where e.team_id = p_team_id
    and not t.is_private
    and t.status in ('live', 'finished')
    and e.status = 'accepted'
    and e.checked_in_at is not null
  order by t.starts_at desc;
$$;

revoke all on function public.team_tournaments(uuid) from public;
grant execute on function public.team_tournaments(uuid) to anon, authenticated;
