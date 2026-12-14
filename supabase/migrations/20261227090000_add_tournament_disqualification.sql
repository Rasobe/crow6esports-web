-- Descalificar o retirar a un equipo con el torneo en juego: sus partidos pasan a ser victoria
-- del rival (lo hace el servidor) y en público se ve que está descalificado.
alter table public.tournament_entries add column disqualified_at timestamptz;

-- Igual que antes, y además si está descalificado. Cambiar las columnas obliga a crearla de nuevo
drop function public.tournament_public_entries(text);

create function public.tournament_public_entries(p_slug text)
returns table (
  id uuid,
  name text,
  tag text,
  logo_file text,
  status text,
  seed integer,
  checked_in_at timestamptz,
  disqualified_at timestamptz,
  players jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.name, e.tag, e.logo_file, e.status, e.seed, e.checked_in_at, e.disqualified_at,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'public_id', pr.public_id,
          'display_name', p.display_name,
          'avatar_url', pr.avatar_url,
          'is_starter', p.is_starter,
          'rank', r.rank
        ) order by p.position
      ) filter (where p.user_id is not null),
      '[]'::jsonb
    )
  from public.tournaments t
  join public.tournament_entries e on e.tournament_id = t.id
  left join public.tournament_entry_players p on p.entry_id = e.id
  left join public.profiles pr on pr.user_id = p.user_id
  left join public.profile_ranks r on r.user_id = p.user_id and r.playlist = t.mode
  where t.slug = p_slug and t.status <> 'draft' and e.status in ('accepted', 'waitlisted')
  group by e.id
  order by e.status, e.seed nulls last, e.created_at;
$$;

revoke all on function public.tournament_public_entries(text) from public;
grant execute on function public.tournament_public_entries(text) to anon, authenticated;
