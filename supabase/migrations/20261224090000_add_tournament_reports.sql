-- Resultados que ponen los equipos: cada uno el suyo, con captura opcional. Si coinciden, o si el
-- rival no contesta a tiempo, el servidor cierra el partido; si no, decide un admin.

-- Marcador de cada partida: [{"a": 2, "b": 1}, ...]. Null si el resultado lo puso un admin
alter table public.tournament_matches add column games jsonb;

-- Aparte de los partidos, que se leen en público: solo se enseñan a los dos equipos y al panel
create table public.tournament_reports (
  match_id uuid not null references public.tournament_matches (id) on delete cascade,
  slot text not null check (slot in ('a', 'b')),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  games jsonb not null check (jsonb_typeof(games) = 'array'),
  evidence_file text,
  reported_at timestamptz not null default clock_timestamp(),
  primary key (match_id, slot)
);

create index tournament_reports_tournament_idx on public.tournament_reports (tournament_id);

alter table public.tournament_reports enable row level security;
revoke all on public.tournament_reports from anon, authenticated;

-- Con otro rival u otra hora tampoco valen los resultados que se hubieran puesto
create or replace function public.tournament_match_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new_teams boolean := new.entry_a_id is distinct from old.entry_a_id
    or new.entry_b_id is distinct from old.entry_b_id;
begin
  if v_new_teams then
    delete from public.tournament_rooms where match_id = new.id;
  end if;
  if v_new_teams or new.starts_at is distinct from old.starts_at then
    delete from public.tournament_reports where match_id = new.id;
    new.ready_a_at := null;
    new.ready_b_at := null;
  end if;
  return new;
end;
$$;

-- Igual que antes, y además el marcador de cada partida
create or replace function public.save_tournament_matches(
  p_tournament_id uuid,
  p_revision integer,
  p_matches jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_saved integer;
begin
  update public.tournaments set matches_revision = matches_revision + 1
  where id = p_tournament_id and matches_revision = p_revision;
  if not found then
    return false;
  end if;

  update public.tournament_matches m
  set entry_a_id = r.entry_a_id,
    entry_b_id = r.entry_b_id,
    starts_at = r.starts_at,
    score_a = r.score_a,
    score_b = r.score_b,
    winner_id = r.winner_id,
    status = r.status,
    is_forfeit = r.is_forfeit,
    games = nullif(r.games, 'null'::jsonb)
  from jsonb_populate_recordset(null::public.tournament_matches, p_matches) r
  where m.id = r.id and m.tournament_id = p_tournament_id;
  get diagnostics v_saved = row_count;
  if v_saved <> jsonb_array_length(p_matches) then
    raise exception 'stale_matches';
  end if;
  return true;
end;
$$;

-- Quien pone un resultado ha estado en la sala: cuenta también como listo. Corregirlo reinicia el
-- plazo del rival. False si el partido ya está cerrado
create function public.save_tournament_report(
  p_match_id uuid,
  p_slot text,
  p_games jsonb,
  p_evidence_file text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tournament_id uuid;
begin
  -- Primero el torneo, como al guardar partidos: así nunca se esperan el uno al otro
  update public.tournaments set matches_revision = matches_revision + 1
  where id = (select tournament_id from public.tournament_matches where id = p_match_id)
  returning id into v_tournament_id;

  update public.tournament_matches
  set ready_a_at = case when p_slot = 'a' then coalesce(ready_a_at, now()) else ready_a_at end,
    ready_b_at = case when p_slot = 'b' then coalesce(ready_b_at, now()) else ready_b_at end
  where id = p_match_id and status <> 'finished'
    and entry_a_id is not null and entry_b_id is not null;
  if not found then
    return false;
  end if;

  insert into public.tournament_reports (match_id, slot, tournament_id, games, evidence_file)
  values (p_match_id, p_slot, v_tournament_id, p_games, p_evidence_file)
  on conflict (match_id, slot) do update
  set games = excluded.games,
    evidence_file = coalesce(excluded.evidence_file, public.tournament_reports.evidence_file),
    reported_at = clock_timestamp();
  return true;
end;
$$;

revoke all on function public.save_tournament_report(uuid, text, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.save_tournament_report(uuid, text, jsonb, text) to service_role;

-- Capturas: privado, solo se ven desde el panel
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tournament-evidence', 'tournament-evidence', false, 4194304, array['image/jpeg', 'image/png']
)
on conflict (id) do nothing;
