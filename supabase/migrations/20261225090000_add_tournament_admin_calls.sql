-- "Llamar a un admin" desde la página de un partido. Solo las leen el equipo que llama y el panel.

create table public.tournament_admin_calls (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  match_id uuid not null references public.tournament_matches (id) on delete cascade,
  entry_id uuid not null references public.tournament_entries (id) on delete cascade,
  reason text not null check (reason in ('rival_missing', 'disconnect', 'dispute', 'other')),
  message text not null default '' check (char_length(message) <= 300),
  created_at timestamptz not null default now(),
  taken_at timestamptz,
  resolved_at timestamptz
);

-- Una sola llamada abierta por equipo y partido: insistir no llena la bandeja
create unique index tournament_admin_calls_open_idx
  on public.tournament_admin_calls (match_id, entry_id)
  where resolved_at is null;
create index tournament_admin_calls_tournament_idx
  on public.tournament_admin_calls (tournament_id, created_at)
  where resolved_at is null;

alter table public.tournament_admin_calls enable row level security;
revoke all on public.tournament_admin_calls from anon, authenticated;
