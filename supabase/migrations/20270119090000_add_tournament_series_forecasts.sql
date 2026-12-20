-- Predicción de la IA para cada serie de un torneo, hecha cuando ya tiene sus dos equipos y antes de
-- jugarse. Se guardan los equipos para los que se hizo: si cambian, se pide otra.
create table public.tournament_series_forecasts (
  match_id uuid primary key references public.tournament_matches (id) on delete cascade,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  team_a_id uuid not null references public.tournament_entries (id) on delete cascade,
  team_b_id uuid not null references public.tournament_entries (id) on delete cascade,
  winner_id uuid not null references public.tournament_entries (id) on delete cascade,
  winner_maps smallint not null check (winner_maps between 1 and 4),
  loser_maps smallint not null check (loser_maps >= 0 and loser_maps < winner_maps),
  -- Probabilidad de que gane el favorito
  chance smallint not null check (chance between 50 and 99),
  reason_es text not null check (char_length(reason_es) between 1 and 400),
  reason_en text not null check (char_length(reason_en) between 1 and 400),
  created_at timestamptz not null default now(),
  check (winner_id in (team_a_id, team_b_id))
);

create index tournament_series_forecasts_tournament_idx
  on public.tournament_series_forecasts (tournament_id);
create index tournament_series_forecasts_team_a_idx on public.tournament_series_forecasts (team_a_id);
create index tournament_series_forecasts_team_b_idx on public.tournament_series_forecasts (team_b_id);
create index tournament_series_forecasts_winner_idx on public.tournament_series_forecasts (winner_id);

-- Sin políticas: solo el servidor (service role) lee y escribe
alter table public.tournament_series_forecasts enable row level security;
revoke all on public.tournament_series_forecasts from anon, authenticated;
