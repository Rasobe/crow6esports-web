-- Retransmisión de un torneo: qué serie está en antena y cómo va partida a partida. El marcador en
-- vivo va aparte del resultado de la serie (score_a/score_b), que sigue siendo lo único que hace
-- avanzar el cuadro.
create table public.tournament_broadcasts (
  tournament_id uuid primary key references public.tournaments (id) on delete cascade,
  match_id uuid references public.tournament_matches (id) on delete set null,
  -- Los equipos salen cambiados de lado en el juego respecto al cuadro
  is_swapped boolean not null default false,
  -- El marcador de OBS se esconde (repeticiones, entrevistas, pausas)
  is_hidden boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Quién ganó cada partida de una serie, en orden ('a' o 'b')
create table public.tournament_live_games (
  match_id uuid primary key references public.tournament_matches (id) on delete cascade,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  winners text[] not null default '{}'
    check (winners <@ array['a', 'b'] and cardinality(winners) <= 7),
  updated_at timestamptz not null default now()
);

create index tournament_live_games_tournament_idx on public.tournament_live_games (tournament_id);

-- Sin políticas: solo el servidor (service role) lee y escribe
alter table public.tournament_broadcasts enable row level security;
alter table public.tournament_live_games enable row level security;
revoke all on public.tournament_broadcasts from anon, authenticated;
revoke all on public.tournament_live_games from anon, authenticated;

-- Cambia las partidas solo si siguen como las vio quien pulsó: dos admins a la vez no se pisan
create function public.replace_tournament_live_games(
  p_tournament_id uuid,
  p_match_id uuid,
  p_previous text[],
  p_winners text[]
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if cardinality(p_previous) = 0 then
    insert into public.tournament_live_games (match_id, tournament_id, winners)
    values (p_match_id, p_tournament_id, p_winners)
    on conflict (match_id) do update
      set winners = excluded.winners, updated_at = now()
      where cardinality(public.tournament_live_games.winners) = 0;
    return found;
  end if;
  update public.tournament_live_games
    set winners = p_winners, updated_at = now()
    where match_id = p_match_id and tournament_id = p_tournament_id and winners = p_previous;
  return found;
end;
$$;

revoke all on function public.replace_tournament_live_games(uuid, uuid, text[], text[])
  from public, anon, authenticated;
grant execute on function public.replace_tournament_live_games(uuid, uuid, text[], text[])
  to service_role;
