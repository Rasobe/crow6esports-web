-- Torneos de Crow 6: torneo, inscripciones (con copia del equipo y su roster) y partidos.
-- Las tablas no tienen políticas ni permisos: se leen con las funciones de abajo, que piden el
-- slug, así que un torneo privado solo lo ve quien tiene su enlace. Los jugadores se inscriben
-- con funciones que comprueban permisos y límites; el panel escribe con la clave de servicio.

create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name text not null check (name = btrim(name) and char_length(name) between 3 and 80),
  mode text not null check (mode in ('1v1', '2v2', '3v3')),
  format text not null check (format in ('single_elim', 'double_elim', 'swiss')),
  capacity integer not null check (capacity between 2 and 256),
  is_private boolean not null default true,
  approval text not null default 'auto' check (approval in ('auto', 'manual')),
  status text not null default 'draft'
    check (status in ('draft', 'registration', 'check_in', 'live', 'finished')),
  starts_at timestamptz not null,
  rules text not null default '' check (char_length(rules) <= 20000),
  stream_url text check (stream_url is null or stream_url ~ '^https://'),
  best_of_upper integer not null default 5 check (best_of_upper in (3, 5, 7)),
  best_of_lower integer not null default 5 check (best_of_lower in (3, 5, 7)),
  best_of_final integer not null default 7 check (best_of_final in (3, 5, 7)),
  best_of_swiss integer not null default 5 check (best_of_swiss in (3, 5, 7)),
  grand_final_reset boolean not null default true,
  swiss_groups integer check (swiss_groups in (1, 2)),
  swiss_wins integer check (swiss_wins between 1 and 5),
  swiss_losses integer check (swiss_losses between 1 and 5),
  playoff_format text check (playoff_format in ('single_elim', 'double_elim')),
  constraint tournaments_swiss_check check (
    (format = 'swiss') = (swiss_groups is not null)
    and (format = 'swiss') = (swiss_wins is not null)
    and (format = 'swiss') = (swiss_losses is not null)
    and (format = 'swiss') = (playoff_format is not null)
  ),
  -- El enlace de un torneo privado acaba en un código que no se puede adivinar
  constraint tournaments_private_slug_check check (not is_private or slug ~ '-[a-z0-9]{10}$')
);

-- Nombre, tag y logo son una copia: cambiar el equipo después no altera el torneo.
-- En 1v1 no hay equipo: team_id y tag quedan a null.
create table public.tournament_entries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default clock_timestamp(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  team_id uuid references public.teams (id) on delete set null,
  registered_by uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 64),
  tag text check (tag ~ '^[A-Z0-9]{2,6}$'),
  logo_file text,
  status text not null check (status in ('pending', 'accepted', 'waitlisted', 'rejected')),
  seed integer check (seed > 0),
  checked_in_at timestamptz,
  unique (id, tournament_id),
  unique (tournament_id, team_id),
  unique (tournament_id, seed)
);

create index tournament_entries_team_idx on public.tournament_entries (team_id);
create index tournament_entries_registered_by_idx on public.tournament_entries (registered_by);

create table public.tournament_entry_players (
  entry_id uuid not null,
  tournament_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 64),
  is_starter boolean not null,
  position integer not null check (position >= 0),
  -- False si se rechaza la inscripción: el jugador queda libre para ir con otro equipo
  is_active boolean not null default true,
  primary key (entry_id, user_id),
  foreign key (entry_id, tournament_id)
    references public.tournament_entries (id, tournament_id) on delete cascade
);

-- Nadie juega con dos equipos en el mismo torneo
create unique index tournament_entry_players_once_key
  on public.tournament_entry_players (tournament_id, user_id) where is_active;
create index tournament_entry_players_user_idx on public.tournament_entry_players (user_id);

-- El servidor genera los ids para insertar un cuadro entero, con sus punteros, de una vez
create table public.tournament_matches (
  id uuid primary key,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  side text not null check (side in ('upper', 'lower', 'final', 'swiss')),
  -- Grupo del suizo, empezando en 0; el cuadro usa siempre el 0
  group_index integer not null default 0 check (group_index in (0, 1)),
  round integer not null check (round > 0),
  position integer not null check (position >= 0),
  best_of integer not null check (best_of in (3, 5, 7)),
  entry_a_id uuid references public.tournament_entries (id) on delete set null,
  entry_b_id uuid references public.tournament_entries (id) on delete set null,
  starts_at timestamptz,
  score_a integer check (score_a >= 0),
  score_b integer check (score_b >= 0),
  winner_id uuid references public.tournament_entries (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'live', 'finished')),
  next_winner_match_id uuid references public.tournament_matches (id) on delete set null,
  next_winner_slot text check (next_winner_slot in ('a', 'b')),
  next_loser_match_id uuid references public.tournament_matches (id) on delete set null,
  next_loser_slot text check (next_loser_slot in ('a', 'b')),
  unique (tournament_id, side, group_index, round, position)
);

alter table public.tournaments enable row level security;
alter table public.tournament_entries enable row level security;
alter table public.tournament_entry_players enable row level security;
alter table public.tournament_matches enable row level security;

revoke all on
  public.tournaments,
  public.tournament_entries,
  public.tournament_entry_players,
  public.tournament_matches
from anon, authenticated;

-- Internas -------------------------------------------------------------------------------

-- Bloquea el torneo mientras dura la transacción: dos inscripciones a la vez no se reparten la
-- última plaza
create function public.tournament_lock_open(p_tournament_id uuid, p_statuses text[])
returns public.tournaments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tournament public.tournaments;
begin
  select * into v_tournament from public.tournaments where id = p_tournament_id for update;
  if v_tournament.id is null or v_tournament.status = 'draft' then
    raise exception 'tournament_not_found';
  end if;
  if not (v_tournament.status = any (p_statuses)) then
    raise exception 'registration_closed';
  end if;
  return v_tournament;
end;
$$;

create function public.tournament_is_full(p_tournament_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (
    select count(*) from public.tournament_entries
    where tournament_id = p_tournament_id and status = 'accepted'
  ) >= (select capacity from public.tournaments where id = p_tournament_id);
$$;

-- Con aprobación automática, una plaza libre es para el primero de la lista de espera
create function public.tournament_fill_vacancies(p_tournament_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next uuid;
begin
  if (select approval from public.tournaments where id = p_tournament_id) <> 'auto' then
    return;
  end if;
  while not public.tournament_is_full(p_tournament_id) loop
    select id into v_next from public.tournament_entries
    where tournament_id = p_tournament_id and status = 'waitlisted'
    order by created_at, id
    limit 1;
    exit when v_next is null;
    update public.tournament_entries set status = 'accepted' where id = v_next;
  end loop;
end;
$$;

create function public.tournament_entry_status(p_tournament public.tournaments)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.tournament_is_full(p_tournament.id) then 'waitlisted'
    when p_tournament.approval = 'manual' then 'pending'
    else 'accepted'
  end;
$$;

-- Un equipo lo gestionan su dueño y sus managers; en 1v1, o si el equipo ya no existe, quien
-- hizo la inscripción
create function public.tournament_can_manage_entry(p_entry public.tournament_entries)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_entry.team_id is null then
      coalesce(p_entry.registered_by = (select auth.uid()), false)
    else exists (
      select 1 from public.teams
      where id = p_entry.team_id and captain_id = (select auth.uid())
    ) or exists (
      select 1 from public.team_members
      where team_id = p_entry.team_id and user_id = (select auth.uid()) and is_manager
    )
  end;
$$;

-- Jugadores ------------------------------------------------------------------------------

create function public.register_tournament_team(
  p_slug text,
  p_team_id uuid,
  p_starters text[],
  p_substitutes text[]
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_tournament public.tournaments;
  v_roster text[] := coalesce(p_starters, '{}') || coalesce(p_substitutes, '{}');
  v_entry uuid;
  v_status text;
begin
  if v_user is null then
    raise exception 'login_required';
  end if;
  v_tournament := public.tournament_lock_open(
    (select id from public.tournaments where slug = p_slug), array['registration']
  );
  if v_tournament.mode = '1v1' then
    raise exception 'invalid_roster';
  end if;
  perform public.team_assert_manager(p_team_id);
  if exists (
    select 1 from public.tournament_entries
    where tournament_id = v_tournament.id and team_id = p_team_id
  ) then
    raise exception 'already_registered';
  end if;

  -- Titulares según la modalidad, hasta 2 suplentes, y todos miembros que juegan (sin staff)
  if cardinality(coalesce(p_starters, '{}')) <> left(v_tournament.mode, 1)::integer
    or cardinality(coalesce(p_substitutes, '{}')) > 2
    or (select count(distinct item) from unnest(v_roster) as item) <> cardinality(v_roster)
    or (
      select count(*)
      from public.team_members m
      join public.profiles p on p.user_id = m.user_id
      where m.team_id = p_team_id and m.plays and p.public_id = any (v_roster)
    ) <> cardinality(v_roster)
  then
    raise exception 'invalid_roster';
  end if;
  if exists (
    select 1
    from public.tournament_entry_players e
    join public.profiles p on p.user_id = e.user_id
    where e.tournament_id = v_tournament.id and e.is_active and p.public_id = any (v_roster)
  ) then
    raise exception 'player_taken';
  end if;

  v_status := public.tournament_entry_status(v_tournament);
  insert into public.tournament_entries
    (tournament_id, team_id, registered_by, name, tag, logo_file, status)
  select v_tournament.id, t.id, v_user, t.name, t.tag, t.logo_file, v_status
  from public.teams t where t.id = p_team_id
  returning id into v_entry;

  insert into public.tournament_entry_players
    (entry_id, tournament_id, user_id, display_name, is_starter, position)
  select v_entry, v_tournament.id, p.user_id, p.display_name,
    item.ordinality <= cardinality(p_starters), item.ordinality - 1
  from unnest(v_roster) with ordinality as item (public_id, ordinality)
  join public.profiles p on p.public_id = item.public_id;
  return v_status;
end;
$$;

create function public.register_tournament_solo(p_slug text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_tournament public.tournaments;
  v_name text;
  v_entry uuid;
  v_status text;
begin
  if v_user is null then
    raise exception 'login_required';
  end if;
  v_tournament := public.tournament_lock_open(
    (select id from public.tournaments where slug = p_slug), array['registration']
  );
  if v_tournament.mode <> '1v1' then
    raise exception 'team_required';
  end if;
  select display_name into v_name from public.profiles where user_id = v_user;
  if v_name is null then
    raise exception 'no_profile';
  end if;
  if exists (
    select 1 from public.tournament_entry_players
    where tournament_id = v_tournament.id and user_id = v_user
  ) then
    raise exception 'already_registered';
  end if;

  v_status := public.tournament_entry_status(v_tournament);
  insert into public.tournament_entries (tournament_id, registered_by, name, status)
  values (v_tournament.id, v_user, v_name, v_status)
  returning id into v_entry;
  insert into public.tournament_entry_players
    (entry_id, tournament_id, user_id, display_name, is_starter, position)
  values (v_entry, v_tournament.id, v_user, v_name, true, 0);
  return v_status;
end;
$$;

-- Hasta que empieza el torneo. Una inscripción rechazada no se borra: evita que se repita
create function public.withdraw_tournament_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.tournament_entries;
begin
  select * into v_entry from public.tournament_entries where id = p_entry_id;
  if v_entry.id is null or not public.tournament_can_manage_entry(v_entry) then
    raise exception 'not_manager';
  end if;
  perform public.tournament_lock_open(
    v_entry.tournament_id, array['registration', 'check_in']
  );
  delete from public.tournament_entries where id = p_entry_id and status <> 'rejected';
  if not found then
    raise exception 'entry_rejected';
  end if;
  perform public.tournament_fill_vacancies(v_entry.tournament_id);
end;
$$;

create function public.check_in_tournament_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.tournament_entries;
begin
  select * into v_entry from public.tournament_entries where id = p_entry_id;
  if v_entry.id is null or not public.tournament_can_manage_entry(v_entry) then
    raise exception 'not_manager';
  end if;
  perform public.tournament_lock_open(v_entry.tournament_id, array['check_in']);
  update public.tournament_entries set checked_in_at = coalesce(checked_in_at, now())
  where id = p_entry_id and status = 'accepted';
  if not found then
    raise exception 'not_accepted';
  end if;
end;
$$;

-- Las inscripciones que puede gestionar quien ha entrado, o en las que juega
create function public.my_tournament_entries(p_slug text)
returns table (id uuid, name text, status text, checked_in_at timestamptz, can_manage boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.name, e.status, e.checked_in_at, public.tournament_can_manage_entry(e)
  from public.tournaments t
  join public.tournament_entries e on e.tournament_id = t.id
  where t.slug = p_slug and t.status <> 'draft' and (
    public.tournament_can_manage_entry(e) or exists (
      select 1 from public.tournament_entry_players p
      where p.entry_id = e.id and p.user_id = (select auth.uid())
    )
  )
  order by e.created_at;
$$;

-- Lectura pública ------------------------------------------------------------------------

create function public.public_tournaments()
returns setof public.tournaments
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.tournaments
  where status <> 'draft' and not is_private
  order by starts_at desc;
$$;

create function public.tournament_by_slug(p_slug text)
returns setof public.tournaments
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.tournaments where slug = p_slug and status <> 'draft';
$$;

-- Solo aceptados y lista de espera: lo pendiente y lo rechazado no se enseña
create function public.tournament_public_entries(p_slug text)
returns table (
  id uuid,
  name text,
  tag text,
  logo_file text,
  status text,
  seed integer,
  checked_in_at timestamptz,
  players jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.name, e.tag, e.logo_file, e.status, e.seed, e.checked_in_at,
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

create function public.tournament_public_matches(p_slug text)
returns setof public.tournament_matches
language sql
stable
security definer
set search_path = ''
as $$
  select m.*
  from public.tournaments t
  join public.tournament_matches m on m.tournament_id = t.id
  where t.slug = p_slug and t.status <> 'draft'
  order by m.side, m.group_index, m.round, m.position;
$$;

-- Panel ----------------------------------------------------------------------------------

create function public.review_tournament_entry(p_entry_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tournament_id uuid;
  v_status text;
begin
  select tournament_id into v_tournament_id
  from public.tournament_entries where id = p_entry_id;
  perform public.tournament_lock_open(v_tournament_id, array['registration', 'check_in']);
  select status into v_status from public.tournament_entries where id = p_entry_id;
  if v_status = (case when p_accept then 'accepted' else 'rejected' end) then
    return;
  end if;
  if p_accept and public.tournament_is_full(v_tournament_id) then
    raise exception 'tournament_full';
  end if;
  -- Al recuperar una rechazada, alguno puede estar ya con otro equipo
  if p_accept and exists (
    select 1
    from public.tournament_entry_players mine
    join public.tournament_entry_players other
      on other.tournament_id = mine.tournament_id and other.user_id = mine.user_id
    where mine.entry_id = p_entry_id and other.entry_id <> p_entry_id and other.is_active
  ) then
    raise exception 'player_taken';
  end if;

  update public.tournament_entries
  set status = case when p_accept then 'accepted' else 'rejected' end,
    seed = null,
    checked_in_at = null
  where id = p_entry_id;
  update public.tournament_entry_players set is_active = p_accept where entry_id = p_entry_id;
  perform public.tournament_fill_vacancies(v_tournament_id);
end;
$$;

-- Permisos -------------------------------------------------------------------------------
-- Supabase da execute a anon y authenticated por defecto: hay que quitárselo también a ellos

revoke all on function public.tournament_lock_open(uuid, text[])
  from public, anon, authenticated;
revoke all on function public.tournament_is_full(uuid) from public, anon, authenticated;
revoke all on function public.tournament_fill_vacancies(uuid) from public, anon, authenticated;
revoke all on function public.tournament_entry_status(public.tournaments)
  from public, anon, authenticated;
revoke all on function public.tournament_can_manage_entry(public.tournament_entries)
  from public, anon, authenticated;
revoke all on function public.review_tournament_entry(uuid, boolean)
  from public, anon, authenticated;
revoke all on function public.register_tournament_team(text, uuid, text[], text[])
  from public, anon;
revoke all on function public.register_tournament_solo(text) from public, anon;
revoke all on function public.withdraw_tournament_entry(uuid) from public, anon;
revoke all on function public.check_in_tournament_entry(uuid) from public, anon;
revoke all on function public.my_tournament_entries(text) from public, anon;
revoke all on function public.public_tournaments() from public;
revoke all on function public.tournament_by_slug(text) from public;
revoke all on function public.tournament_public_entries(text) from public;
revoke all on function public.tournament_public_matches(text) from public;

grant execute on function public.review_tournament_entry(uuid, boolean) to service_role;
grant execute on function public.register_tournament_team(text, uuid, text[], text[])
  to authenticated;
grant execute on function public.register_tournament_solo(text) to authenticated;
grant execute on function public.withdraw_tournament_entry(uuid) to authenticated;
grant execute on function public.check_in_tournament_entry(uuid) to authenticated;
grant execute on function public.my_tournament_entries(text) to authenticated;
grant execute on function public.public_tournaments() to anon, authenticated;
grant execute on function public.tournament_by_slug(text) to anon, authenticated;
grant execute on function public.tournament_public_entries(text) to anon, authenticated;
grant execute on function public.tournament_public_matches(text) to anon, authenticated;
