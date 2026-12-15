-- El dueño o un manager cambia titulares y suplentes de su inscripción hasta hacer el check-in.
-- Hecho el check-in, el roster queda cerrado: a partir de ahí solo lo cambia un admin.

-- Quién puede entrar en cada inscripción que gestiona y aún puede cambiar, con su puesto actual
create function public.my_tournament_roster_options(p_slug text)
returns table (entry_id uuid, public_id text, display_name text, role text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, p.public_id, p.display_name,
    case when ep.user_id is null then '' when ep.is_starter then 'starter' else 'substitute' end
  from public.tournaments t
  join public.tournament_entries e on e.tournament_id = t.id
  join public.team_members m on m.team_id = e.team_id and m.plays
  join public.profiles p on p.user_id = m.user_id
  left join public.tournament_entry_players ep on ep.entry_id = e.id and ep.user_id = m.user_id
  where t.slug = p_slug and t.mode <> '1v1' and t.status in ('registration', 'check_in')
    and e.status <> 'rejected' and e.checked_in_at is null
    and public.tournament_can_manage_entry(e)
    and not exists (
      select 1 from public.tournament_entry_players other
      where other.tournament_id = t.id and other.user_id = m.user_id
        and other.entry_id <> e.id and other.is_active
    )
  order by e.id, coalesce(ep.position, 999), p.display_name;
$$;

create function public.update_tournament_roster(
  p_entry_id uuid,
  p_starters text[],
  p_substitutes text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_entry public.tournament_entries;
  v_tournament public.tournaments;
  v_roster text[] := coalesce(p_starters, '{}') || coalesce(p_substitutes, '{}');
  v_active boolean;
begin
  if v_user is null then
    raise exception 'login_required';
  end if;
  select * into v_entry from public.tournament_entries where id = p_entry_id;
  if v_entry.id is null or not public.tournament_can_manage_entry(v_entry) then
    raise exception 'not_manager';
  end if;
  v_tournament := public.tournament_lock_open(
    v_entry.tournament_id, array['registration', 'check_in']
  );
  -- Después del bloqueo: el check-in podía estar a medias
  select * into v_entry from public.tournament_entries where id = p_entry_id;
  if v_tournament.mode = '1v1' or v_entry.team_id is null then
    raise exception 'invalid_roster';
  end if;
  if v_entry.status = 'rejected' then
    raise exception 'entry_rejected';
  end if;
  if v_entry.checked_in_at is not null then
    raise exception 'roster_locked';
  end if;

  -- Las mismas reglas que al inscribirse
  if cardinality(coalesce(p_starters, '{}')) <> left(v_tournament.mode, 1)::integer
    or cardinality(coalesce(p_substitutes, '{}')) > 2
    or (select count(distinct item) from unnest(v_roster) as item) <> cardinality(v_roster)
    or (
      select count(*)
      from public.team_members m
      join public.profiles p on p.user_id = m.user_id
      where m.team_id = v_entry.team_id and m.plays and p.public_id = any (v_roster)
    ) <> cardinality(v_roster)
  then
    raise exception 'invalid_roster';
  end if;
  if exists (
    select 1
    from public.tournament_entry_players e
    join public.profiles p on p.user_id = e.user_id
    where e.tournament_id = v_tournament.id and e.entry_id <> p_entry_id and e.is_active
      and p.public_id = any (v_roster)
  ) then
    raise exception 'player_taken';
  end if;

  select coalesce(bool_or(is_active), true) into v_active
  from public.tournament_entry_players where entry_id = p_entry_id;
  delete from public.tournament_entry_players where entry_id = p_entry_id;
  insert into public.tournament_entry_players
    (entry_id, tournament_id, user_id, display_name, is_starter, position, is_active)
  select p_entry_id, v_tournament.id, p.user_id, p.display_name,
    item.ordinality <= cardinality(p_starters), item.ordinality - 1, v_active
  from unnest(v_roster) with ordinality as item (public_id, ordinality)
  join public.profiles p on p.public_id = item.public_id;
end;
$$;

revoke all on function public.my_tournament_roster_options(text) from public, anon;
revoke all on function public.update_tournament_roster(uuid, text[], text[]) from public, anon;
grant execute on function public.my_tournament_roster_options(text) to authenticated;
grant execute on function public.update_tournament_roster(uuid, text[], text[]) to authenticated;
