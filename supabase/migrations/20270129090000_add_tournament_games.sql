-- Partidas que manda solo el PC que retransmite, con los datos de Rocket League. Llegan como
-- pendientes y no cuentan hasta que alguien del staff las confirma en la mesa de realización: ahí
-- suman al marcador en vivo (tournament_live_games) y sus datos, a las estadísticas del torneo.

-- La clave de cada torneo: solo se guarda su huella, así que no se puede volver a leer
create table public.tournament_game_feeds (
  tournament_id uuid primary key references public.tournaments (id) on delete cascade,
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  -- La última vez que el PC ha dado señales de vida
  last_seen_at timestamptz
);

create table public.tournament_games (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  -- Huella de la partida: la misma enviada dos veces, o desde dos PC, entra una sola vez
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  received_at timestamptz not null default clock_timestamp(),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'discarded')),
  -- La serie que estaba en antena al llegar
  on_air_match_id uuid references public.tournament_matches (id) on delete set null,
  blue_name text not null default '' check (char_length(blue_name) <= 64),
  orange_name text not null default '' check (char_length(orange_name) <= 64),
  blue_goals integer not null check (blue_goals between 0 and 99),
  orange_goals integer not null check (orange_goals between 0 and 99),
  winner text not null check (winner in ('blue', 'orange')),
  is_overtime boolean not null default false,
  -- Solo con la partida confirmada: su serie, qué partida es y qué equipo iba de azul
  match_id uuid references public.tournament_matches (id) on delete set null,
  game_number integer check (game_number between 1 and 7),
  blue_slot text check (blue_slot in ('a', 'b')),
  unique (tournament_id, fingerprint)
);

create unique index tournament_games_number_key
  on public.tournament_games (match_id, game_number) where status = 'confirmed';
create index tournament_games_on_air_idx on public.tournament_games (on_air_match_id);

create table public.tournament_game_players (
  game_id uuid not null references public.tournament_games (id) on delete cascade,
  position integer not null check (position between 0 and 15),
  side text not null check (side in ('blue', 'orange')),
  name text not null check (char_length(name) between 1 and 64),
  -- La cuenta del juego (Epic|…, Steam|…): reconoce al jugador en las partidas siguientes
  account text check (char_length(account) <= 128),
  score integer not null check (score between 0 and 99999),
  goals integer not null check (goals between 0 and 99),
  assists integer not null check (assists between 0 and 99),
  saves integer not null check (saves between 0 and 999),
  shots integer not null check (shots between 0 and 999),
  demos integer not null check (demos between 0 and 999),
  -- Quién es en la web; null si no se sabe. Al borrar su cuenta se van también sus datos
  user_id uuid references auth.users (id) on delete cascade,
  primary key (game_id, position)
);

create index tournament_game_players_user_idx on public.tournament_game_players (user_id);

-- Sin políticas: solo el servidor (service role) lee y escribe
alter table public.tournament_game_feeds enable row level security;
alter table public.tournament_games enable row level security;
alter table public.tournament_game_players enable row level security;
revoke all on public.tournament_game_feeds from anon, authenticated;
revoke all on public.tournament_games from anon, authenticated;
revoke all on public.tournament_game_players from anon, authenticated;

-- Guarda una partida recibida con sus jugadores: 'created', 'duplicate' o 'full' (demasiadas)
create function public.submit_tournament_game(
  p_tournament_id uuid,
  p_fingerprint text,
  p_game jsonb,
  p_players jsonb
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game_id uuid;
begin
  if exists (
    select 1 from public.tournament_games
    where tournament_id = p_tournament_id and fingerprint = p_fingerprint
  ) then
    return 'duplicate';
  end if;
  if (select count(*) from public.tournament_games where tournament_id = p_tournament_id) >= 1000
  then
    return 'full';
  end if;
  insert into public.tournament_games (
    tournament_id, fingerprint, on_air_match_id, blue_name, orange_name, blue_goals, orange_goals,
    winner, is_overtime
  )
  values (
    p_tournament_id,
    p_fingerprint,
    (select match_id from public.tournament_broadcasts where tournament_id = p_tournament_id),
    p_game ->> 'blue_name',
    p_game ->> 'orange_name',
    (p_game ->> 'blue_goals')::integer,
    (p_game ->> 'orange_goals')::integer,
    p_game ->> 'winner',
    (p_game ->> 'is_overtime')::boolean
  )
  on conflict (tournament_id, fingerprint) do nothing
  returning id into v_game_id;
  if v_game_id is null then
    return 'duplicate';
  end if;
  insert into public.tournament_game_players (
    game_id, position, side, name, account, score, goals, assists, saves, shots, demos
  )
  select v_game_id, p.position, p.side, p.name, p.account, p.score, p.goals, p.assists, p.saves,
    p.shots, p.demos
  from jsonb_to_recordset(p_players) as p(
    position integer, side text, name text, account text, score integer, goals integer,
    assists integer, saves integer, shots integer, demos integer
  );
  return 'created';
end;
$$;

-- Las partidas recibidas con sus jugadores, de la más antigua a la más nueva
create function public.tournament_received_games(p_tournament_id uuid, p_statuses text[])
returns table (
  id uuid,
  received_at timestamptz,
  status text,
  on_air_match_id uuid,
  blue_name text,
  orange_name text,
  blue_goals integer,
  orange_goals integer,
  winner text,
  is_overtime boolean,
  match_id uuid,
  game_number integer,
  blue_slot text,
  players jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.received_at, g.status, g.on_air_match_id, g.blue_name, g.orange_name,
    g.blue_goals, g.orange_goals, g.winner, g.is_overtime, g.match_id, g.game_number, g.blue_slot,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'position', gp.position, 'side', gp.side, 'name', gp.name, 'account', gp.account,
          'score', gp.score, 'goals', gp.goals, 'assists', gp.assists, 'saves', gp.saves,
          'shots', gp.shots, 'demos', gp.demos, 'public_id', p.public_id
        ) order by gp.position
      )
      from public.tournament_game_players gp
      left join public.profiles p on p.user_id = gp.user_id
      where gp.game_id = g.id
    ), '[]'::jsonb)
  from public.tournament_games g
  where g.tournament_id = p_tournament_id and g.status = any (p_statuses)
  order by g.received_at, g.id;
$$;

-- La cuenta de RL Tracker de cada inscrito: su plataforma y su nick ayudan a reconocerlo
create function public.tournament_tracker_accounts(p_tournament_id uuid)
returns table (public_id text, tracker_key text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct p.public_id, p.tracker_key
  from public.tournament_entry_players ep
  join public.profiles p on p.user_id = ep.user_id
  where ep.tournament_id = p_tournament_id and p.tracker_key is not null;
$$;

-- Confirma una partida pendiente. Con p_winners la suma al marcador en vivo, y solo si sigue como
-- lo vio quien pulsó; con null ya estaba apuntada y solo se guardan sus datos. Todo o nada.
create function public.confirm_tournament_game(
  p_tournament_id uuid,
  p_game_id uuid,
  p_match_id uuid,
  p_number integer,
  p_blue_slot text,
  p_previous text[],
  p_winners text[],
  p_players jsonb
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.tournament_games
  where id = p_game_id and tournament_id = p_tournament_id and status = 'pending'
  for update;
  if not found or exists (
    select 1 from public.tournament_games
    where match_id = p_match_id and game_number = p_number and status = 'confirmed'
  ) then
    return false;
  end if;
  if p_winners is not null and not public.replace_tournament_live_games(
    p_tournament_id, p_match_id, p_previous, p_winners
  ) then
    return false;
  end if;
  update public.tournament_games
  set status = 'confirmed', match_id = p_match_id, game_number = p_number, blue_slot = p_blue_slot
  where id = p_game_id;
  update public.tournament_game_players gp
  set user_id = (
    select p.user_id
    from jsonb_to_recordset(p_players) as chosen(position integer, public_id text)
    join public.profiles p on p.public_id = chosen.public_id
    where chosen.position = gp.position
  )
  where gp.game_id = p_game_id;
  return true;
end;
$$;

-- Devuelve partidas a pendientes: hay que volver a decir de qué serie y de quién son
create function public.release_tournament_games(p_game_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.tournament_games
  set status = 'pending', match_id = null, game_number = null, blue_slot = null
  where id = any (p_game_ids);
  update public.tournament_game_players set user_id = null where game_id = any (p_game_ids);
$$;

-- Deshacer la última partida del marcador devuelve a pendiente la que se había confirmado
create function public.release_undone_tournament_games()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.release_tournament_games(array(
    select id from public.tournament_games
    where match_id = new.match_id and status = 'confirmed'
      and game_number > cardinality(new.winners)
  ));
  return new;
end;
$$;

create trigger release_undone_tournament_games
after update of winners on public.tournament_live_games
for each row when (cardinality(new.winners) < cardinality(old.winners))
execute function public.release_undone_tournament_games();

-- Si la serie desaparece o cambia de equipos, sus partidas ya no son suyas
create function public.release_tournament_match_games()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.release_tournament_games(array(
    select id from public.tournament_games where match_id = old.id and status = 'confirmed'
  ));
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger release_deleted_match_games
before delete on public.tournament_matches
for each row execute function public.release_tournament_match_games();

create trigger release_changed_match_games
after update of entry_a_id, entry_b_id on public.tournament_matches
for each row when (
  new.entry_a_id is distinct from old.entry_a_id or new.entry_b_id is distinct from old.entry_b_id
)
execute function public.release_tournament_match_games();

-- A los 60 días se borran además las partidas sin confirmar y las cuentas del juego: quedan solo
-- los datos que se publican
create or replace function public.purge_tournament_private_data(p_tournament_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.tournament_messages
  where match_id in (select id from public.tournament_matches where tournament_id = p_tournament_id);
  delete from public.tournament_chat_mutes where tournament_id = p_tournament_id;
  delete from public.tournament_rooms where tournament_id = p_tournament_id;
  delete from public.player_notifications where tournament_id = p_tournament_id;
  update public.tournament_reports set evidence_file = null
  where tournament_id = p_tournament_id and evidence_file is not null;
  delete from public.tournament_game_feeds where tournament_id = p_tournament_id;
  delete from public.tournament_games
  where tournament_id = p_tournament_id and status <> 'confirmed';
  update public.tournament_game_players set account = null
  where game_id in (select id from public.tournament_games where tournament_id = p_tournament_id);
  update public.tournaments set data_purged_at = now() where id = p_tournament_id;
end;
$$;

revoke all on function public.submit_tournament_game(uuid, text, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function public.tournament_received_games(uuid, text[])
  from public, anon, authenticated;
revoke all on function public.tournament_tracker_accounts(uuid) from public, anon, authenticated;
revoke all on function public.confirm_tournament_game(
  uuid, uuid, uuid, integer, text, text[], text[], jsonb
) from public, anon, authenticated;
revoke all on function public.release_tournament_games(uuid[]) from public, anon, authenticated;
revoke all on function public.release_undone_tournament_games() from public, anon, authenticated;
revoke all on function public.release_tournament_match_games() from public, anon, authenticated;
grant execute on function public.submit_tournament_game(uuid, text, jsonb, jsonb) to service_role;
grant execute on function public.tournament_received_games(uuid, text[]) to service_role;
grant execute on function public.tournament_tracker_accounts(uuid) to service_role;
grant execute on function public.confirm_tournament_game(
  uuid, uuid, uuid, integer, text, text[], text[], jsonb
) to service_role;
grant execute on function public.release_tournament_games(uuid[]) to service_role;
