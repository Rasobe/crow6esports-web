-- Partidas que suben los jugadores con su repetición, además de las que manda el PC que retransmite.
-- Van a la misma tabla: así una partida que llega por los dos caminos cuenta una sola vez.

alter table public.tournament_games
  -- Cuándo empezó, según la repetición
  add column played_at timestamptz,
  -- El equipo que la subió; null si la mandó el PC que retransmite
  add column uploaded_by_entry_id uuid references public.tournament_entries (id) on delete set null;

create index tournament_games_uploaded_by_idx on public.tournament_games (uploaded_by_entry_id);

-- Guarda la partida de una repetición y, con p_number, la confirma como esa partida de la serie:
-- 'confirmed', 'pending' (la revisa el staff), 'duplicate' o 'full'. Los dos equipos pueden subir a la
-- vez: si la serie ya no tiene las p_seen partidas que se miraron, no guarda nada y da 'stale'
create function public.submit_tournament_replay(
  p_tournament_id uuid,
  p_fingerprint text,
  p_game jsonb,
  p_players jsonb,
  p_match_id uuid,
  p_entry_id uuid,
  p_played_at timestamptz,
  p_number integer,
  p_blue_slot text,
  p_known jsonb,
  p_seen integer
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_outcome text;
  v_game_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_match_id::text, 0));
  if (
    select count(*) from public.tournament_games
    where tournament_id = p_tournament_id and coalesce(match_id, on_air_match_id) = p_match_id
  ) <> p_seen then
    return 'stale';
  end if;
  v_outcome := public.submit_tournament_game(p_tournament_id, p_fingerprint, p_game, p_players);
  if v_outcome <> 'created' then
    return v_outcome;
  end if;
  update public.tournament_games
  set on_air_match_id = p_match_id, uploaded_by_entry_id = p_entry_id, played_at = p_played_at
  where tournament_id = p_tournament_id and fingerprint = p_fingerprint
  returning id into v_game_id;
  if p_number is not null and public.confirm_tournament_game(
    p_tournament_id, v_game_id, p_match_id, p_number, p_blue_slot, array[]::text[], null, p_known
  ) then
    return 'confirmed';
  end if;
  return 'pending';
end;
$$;

-- Con cuándo se jugó y quién la subió
drop function public.tournament_received_games(uuid, text[]);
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
  played_at timestamptz,
  uploaded_by_entry_id uuid,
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
    g.blue_goals, g.orange_goals, g.winner, g.is_overtime, g.played_at, g.uploaded_by_entry_id,
    g.match_id, g.game_number, g.blue_slot,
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

revoke all on function public.submit_tournament_replay(
  uuid, text, jsonb, jsonb, uuid, uuid, timestamptz, integer, text, jsonb, integer
) from public, anon, authenticated;
revoke all on function public.tournament_received_games(uuid, text[])
  from public, anon, authenticated;
grant execute on function public.submit_tournament_replay(
  uuid, text, jsonb, jsonb, uuid, uuid, timestamptz, integer, text, jsonb, integer
) to service_role;
grant execute on function public.tournament_received_games(uuid, text[]) to service_role;
