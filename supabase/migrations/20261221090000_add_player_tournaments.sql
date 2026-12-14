-- Los torneos de cada jugador: los suyos en la cuenta y los jugados en su perfil público.
-- Solo añade funciones de lectura: no cambia ninguna tabla.

-- Todo en lo que está inscrito quien ha entrado, aunque lo apuntara su capitán
create function public.my_tournaments()
returns table (
  slug text,
  name text,
  mode text,
  tournament_status text,
  starts_at timestamptz,
  entry_id uuid,
  entry_name text,
  entry_status text,
  checked_in_at timestamptz,
  can_manage boolean,
  -- Null si gestiona el equipo pero no juega
  is_starter boolean,
  has_next_match boolean,
  -- Null mientras no se sepa el rival
  next_rival text
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.slug, t.name, t.mode, t.status, t.starts_at,
    e.id, e.name, e.status, e.checked_in_at,
    public.tournament_can_manage_entry(e), p.is_starter,
    next_match.id is not null, rival.name
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  left join public.tournament_entry_players p
    on p.entry_id = e.id and p.user_id = (select auth.uid())
  left join lateral (
    select m.id, case when m.entry_a_id = e.id then m.entry_b_id else m.entry_a_id end as rival_id
    from public.tournament_matches m
    where t.status = 'live' and m.tournament_id = t.id and m.status <> 'finished'
      and e.id in (m.entry_a_id, m.entry_b_id)
    order by m.round
    limit 1
  ) next_match on true
  left join public.tournament_entries rival on rival.id = next_match.rival_id
  where t.status <> 'draft' and (
    p.user_id is not null or public.tournament_can_manage_entry(e)
  )
  order by t.starts_at desc;
$$;

-- Perfil público: solo torneos públicos ya empezados en los que llegó a jugar
create function public.player_tournaments(p_public_id text)
returns table (
  slug text,
  name text,
  mode text,
  tournament_status text,
  starts_at timestamptz,
  entry_name text,
  is_starter boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.slug, t.name, t.mode, t.status, t.starts_at, e.name, p.is_starter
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

revoke all on function public.my_tournaments() from public, anon;
revoke all on function public.player_tournaments(text) from public;
grant execute on function public.my_tournaments() to authenticated;
grant execute on function public.player_tournaments(text) to anon, authenticated;
