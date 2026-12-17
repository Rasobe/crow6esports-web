-- La plantilla de un equipo enseña si los rangos de cada jugador están verificados por el staff.
-- Solo el estado de la revisión: el MMR sigue sin salir de aquí.

drop function public.team_roster(uuid);

create function public.team_roster(p_team_id uuid)
returns table (
  public_id text,
  display_name text,
  avatar_url text,
  role text,
  plays boolean,
  joined_at timestamptz,
  ranks jsonb,
  rank_status text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    pr.public_id,
    pr.display_name,
    pr.avatar_url,
    case
      when t.captain_id = m.user_id then 'owner'
      when m.is_manager then 'manager'
      else 'member'
    end,
    m.plays,
    m.joined_at,
    coalesce(
      jsonb_agg(
        jsonb_build_object('playlist', r.playlist, 'rank', r.rank, 'updated_at', r.updated_at)
      ) filter (where r.user_id is not null),
      '[]'::jsonb
    ),
    rv.status
  from public.team_members m
  join public.teams t on t.id = m.team_id
  join public.profiles pr on pr.user_id = m.user_id
  left join public.profile_ranks r on r.user_id = m.user_id
  left join public.rank_reviews rv on rv.user_id = m.user_id
  where m.team_id = p_team_id
  group by pr.user_id, pr.public_id, pr.display_name, pr.avatar_url, t.captain_id, m.user_id,
    m.is_manager, m.plays, m.joined_at, rv.status
  order by t.captain_id = m.user_id desc, m.is_manager desc, m.joined_at;
$$;

revoke all on function public.team_roster(uuid) from public;
grant execute on function public.team_roster(uuid) to anon, authenticated;
