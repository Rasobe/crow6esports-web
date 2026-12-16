-- Anuncios del staff a todos los participantes de un torneo: salen en la página del torneo y en
-- la campana de cada jugador inscrito. Los escribe y borra el panel con la clave de servicio.

create table public.tournament_announcements (
  id bigint generated always as identity primary key,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_by text not null,
  created_at timestamptz not null default now()
);

create index tournament_announcements_tournament_idx
  on public.tournament_announcements (tournament_id, id desc);

alter table public.tournament_announcements enable row level security;
revoke all on public.tournament_announcements from anon, authenticated;

alter table public.player_notifications drop constraint player_notifications_kind_check;
alter table public.player_notifications add constraint player_notifications_kind_check
  check (kind in (
    'check_in_open', 'match_ready', 'result_reported', 'call_taken',
    'rank_verified', 'rank_rejected', 'announcement'
  ));
