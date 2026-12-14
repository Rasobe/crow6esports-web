-- Cambiar un jugador del roster después de inscribirse. Solo desde el panel: aquí se vuelve a
-- comprobar todo con el torneo bloqueado, y cada cambio queda apuntado con su motivo.

create table public.tournament_roster_changes (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  entry_id uuid not null references public.tournament_entries (id) on delete cascade,
  -- 'role': titular y suplente del mismo equipo se cambian el puesto
  kind text not null check (kind in ('replace', 'add', 'role')),
  out_user_id uuid references auth.users (id) on delete set null,
  out_name text,
  in_name text not null,
  reason text not null check (char_length(reason) between 3 and 200),
  during_play boolean not null
);

create index tournament_roster_changes_tournament_idx
  on public.tournament_roster_changes (tournament_id, id);
create index tournament_roster_changes_out_user_idx
  on public.tournament_roster_changes (out_user_id);
create index tournament_roster_changes_entry_idx on public.tournament_roster_changes (entry_id);

alter table public.tournament_roster_changes enable row level security;
revoke all on public.tournament_roster_changes from anon, authenticated;

-- Si ya está con un equipo, o salió de otro con el torneo en juego: nadie juega con dos
create function public.tournament_player_taken(
  p_tournament_id uuid, p_entry_id uuid, p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tournament_entry_players
    where tournament_id = p_tournament_id and user_id = p_user_id
      and (is_active or entry_id = p_entry_id)
  ) or exists (
    select 1 from public.tournament_roster_changes
    where tournament_id = p_tournament_id and entry_id <> p_entry_id
      and out_user_id = p_user_id and kind = 'replace' and during_play
  );
$$;

-- Quién puede entrar en cada inscripción: miembros de su equipo que juegan y están libres
create function public.tournament_roster_options(p_tournament_id uuid)
returns table (
  entry_id uuid, public_id text, display_name text, rank text, joined_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, p.public_id, p.display_name, r.rank, m.joined_at
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  join public.team_members m on m.team_id = e.team_id and m.plays
  join public.profiles p on p.user_id = m.user_id
  left join public.profile_ranks r on r.user_id = m.user_id and r.playlist = t.mode
  where e.tournament_id = p_tournament_id and e.status <> 'rejected'
    and not public.tournament_player_taken(t.id, e.id, m.user_id)
  order by e.id, p.display_name;
$$;

-- `p_out` null ocupa un hueco libre, primero de titular
create function public.change_tournament_roster(
  p_entry_id uuid, p_out text, p_in text, p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tournament public.tournaments;
  v_entry public.tournament_entries;
  v_out public.tournament_entry_players;
  v_current public.tournament_entry_players;
  v_in uuid;
  v_in_name text;
  v_kind text;
  v_starters integer;
begin
  v_tournament := public.tournament_lock_open(
    (select tournament_id from public.tournament_entries where id = p_entry_id),
    array['registration', 'check_in', 'live']
  );
  -- Después del bloqueo: otro cambio podía estar a medias
  select * into v_entry from public.tournament_entries where id = p_entry_id;
  select user_id, display_name into v_in, v_in_name from public.profiles where public_id = p_in;
  if v_tournament.mode = '1v1' or v_entry.id is null or v_entry.status = 'rejected'
    or v_entry.disqualified_at is not null or v_in is null
  then
    raise exception 'invalid_roster';
  end if;

  if p_out is not null then
    select e.* into v_out
    from public.tournament_entry_players e
    join public.profiles p on p.user_id = e.user_id
    where e.entry_id = p_entry_id and p.public_id = p_out;
    if v_out.user_id is null or v_out.user_id = v_in then
      raise exception 'invalid_roster';
    end if;
  end if;
  select * into v_current from public.tournament_entry_players
  where entry_id = p_entry_id and user_id = v_in;

  if v_current.user_id is not null then
    -- Solo titular por suplente: si se envía dos veces, la segunda no lo deshace
    if v_out.user_id is null or not v_out.is_starter or v_current.is_starter then
      raise exception 'invalid_roster';
    end if;
    v_kind := 'role';
    update public.tournament_entry_players
    set is_starter = user_id = v_in,
      position = case when user_id = v_in then v_out.position else v_current.position end
    where entry_id = p_entry_id and user_id in (v_in, v_out.user_id);
  else
    if not exists (
      select 1 from public.team_members
      where team_id = v_entry.team_id and user_id = v_in and plays
    ) then
      raise exception 'invalid_roster';
    end if;
    if public.tournament_player_taken(v_tournament.id, p_entry_id, v_in) then
      raise exception 'player_taken';
    end if;
    if v_out.user_id is not null then
      v_kind := 'replace';
      delete from public.tournament_entry_players
      where entry_id = p_entry_id and user_id = v_out.user_id;
    else
      v_kind := 'add';
      select count(*) into v_starters from public.tournament_entry_players
      where entry_id = p_entry_id and is_starter;
      v_out.is_starter := v_starters < left(v_tournament.mode, 1)::integer;
      if not v_out.is_starter and (
        select count(*) from public.tournament_entry_players
        where entry_id = p_entry_id and not is_starter
      ) >= 2 then
        raise exception 'invalid_roster';
      end if;
      select coalesce(max(position), -1) + 1 into v_out.position
      from public.tournament_entry_players where entry_id = p_entry_id;
    end if;
    insert into public.tournament_entry_players
      (entry_id, tournament_id, user_id, display_name, is_starter, position)
    values
      (p_entry_id, v_tournament.id, v_in, v_in_name, v_out.is_starter, v_out.position);
  end if;

  insert into public.tournament_roster_changes
    (tournament_id, entry_id, kind, out_user_id, out_name, in_name, reason, during_play)
  values (v_tournament.id, p_entry_id, v_kind, v_out.user_id, v_out.display_name, v_in_name,
    btrim(p_reason), v_tournament.status = 'live');

  if v_tournament.status <> 'live' then
    return;
  end if;
  -- Quien sale conoce la contraseña: sala nueva, salvo que ya estén entrando en ella
  if v_kind = 'replace' then
    delete from public.tournament_rooms r
    using public.tournament_matches m
    where m.id = r.match_id and p_entry_id in (m.entry_a_id, m.entry_b_id)
      and m.status <> 'finished' and m.ready_a_at is null and m.ready_b_at is null;
  end if;
  -- El rival tiene que enterarse
  insert into public.tournament_messages (match_id, author_name, body)
  select m.id, 'Admin', case v_kind
      when 'add' then format('Cambio en %s: entra %s.', v_entry.name, v_in_name)
      when 'role' then format('Cambio en %s: %s pasa a titular y %s a suplente.',
        v_entry.name, v_in_name, v_out.display_name)
      else format('Cambio en %s: entra %s por %s.', v_entry.name, v_in_name, v_out.display_name)
    end
  from public.tournament_matches m
  where p_entry_id in (m.entry_a_id, m.entry_b_id) and m.status <> 'finished'
    and m.entry_a_id is not null and m.entry_b_id is not null;
end;
$$;

revoke all on function public.tournament_player_taken(uuid, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.tournament_roster_options(uuid) from public, anon, authenticated;
revoke all on function public.change_tournament_roster(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.tournament_roster_options(uuid) to service_role;
grant execute on function public.change_tournament_roster(uuid, text, text, text) to service_role;
