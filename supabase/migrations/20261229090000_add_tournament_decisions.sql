-- Registro de decisiones: qué ha hecho cada admin en un torneo, cuándo y por qué. Solo se añade:
-- ni siquiera el servidor puede cambiar o borrar una línea. Se va al borrar el torneo.

create table public.tournament_decisions (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  -- Null si no es de un partido, o si el partido se borró al volver al check-in
  match_id uuid references public.tournament_matches (id) on delete set null,
  admin_email text not null check (admin_email <> ''),
  action text not null,
  -- Con los nombres de ese momento
  summary text not null,
  reason text check (char_length(reason) between 3 and 200)
);

create index tournament_decisions_tournament_idx on public.tournament_decisions (tournament_id, id);
create index tournament_decisions_match_idx on public.tournament_decisions (match_id);

alter table public.tournament_decisions enable row level security;
revoke all on public.tournament_decisions from anon, authenticated, service_role;
grant select, insert on public.tournament_decisions to service_role;
