-- Torneos por niveles: un rango máximo opcional. Cuenta el peak verificado de cada jugador en la
-- modalidad del torneo, titulares y suplentes. Sin límite (null), no cambia nada.

-- De menor a mayor, como RL_RANKS en src/domain/players/rl-profile.ts
create function public.rl_rank_index(p_rank text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select array_position(array[
    'bronze_1', 'bronze_2', 'bronze_3', 'silver_1', 'silver_2', 'silver_3',
    'gold_1', 'gold_2', 'gold_3', 'platinum_1', 'platinum_2', 'platinum_3',
    'diamond_1', 'diamond_2', 'diamond_3', 'champion_1', 'champion_2', 'champion_3',
    'grand_champion_1', 'grand_champion_2', 'grand_champion_3', 'supersonic_legend'
  ], p_rank);
$$;

alter table public.tournaments
  add column max_rank text check (max_rank is null or public.rl_rank_index(max_rank) is not null);

-- Como la verificación: lo que hace el servidor con la clave de servicio (cambios de roster del
-- staff, equipos de prueba) no se comprueba. El panel enseña a quien pase del límite.
create function public.tournament_player_within_rank_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mode text;
  v_cap text;
  v_peak text;
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  select t.mode, t.max_rank into v_mode, v_cap
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  where e.id = new.entry_id;
  if v_cap is null then
    return new;
  end if;
  select rank into v_peak
  from public.profile_ranks
  where user_id = new.user_id and playlist = v_mode;
  if v_peak is null then
    raise exception 'rank_missing';
  end if;
  if public.rl_rank_index(v_peak) > public.rl_rank_index(v_cap) then
    raise exception 'over_rank_cap';
  end if;
  return new;
end;
$$;

revoke all on function public.tournament_player_within_rank_cap() from public, anon, authenticated;

create trigger tournament_player_within_rank_cap
  before insert on public.tournament_entry_players
  for each row
  execute function public.tournament_player_within_rank_cap();
