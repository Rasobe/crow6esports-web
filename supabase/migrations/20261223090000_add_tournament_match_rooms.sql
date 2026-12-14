-- Partidos que gestionan los propios equipos: sala, "estamos listos", tiempo de cortesía y
-- victoria por incomparecencia. Todo lo escribe el servidor con la clave de servicio.

alter table public.tournaments
  add column courtesy_minutes integer not null default 10 check (courtesy_minutes between 5 and 60),
  -- Sube con cada cambio en los partidos: quien guarda sobre datos viejos tiene que repetir
  add column matches_revision integer not null default 0;

alter table public.tournament_matches
  add column ready_a_at timestamptz,
  add column ready_b_at timestamptz,
  add column is_forfeit boolean not null default false;

-- Aparte de los partidos, que se leen en público: la sala solo la ven los dos equipos
create table public.tournament_rooms (
  match_id uuid primary key references public.tournament_matches (id) on delete cascade,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  name text not null check (char_length(name) between 4 and 32),
  password text not null check (char_length(password) between 4 and 32),
  unique (tournament_id, name)
);

alter table public.tournament_rooms enable row level security;
revoke all on public.tournament_rooms from anon, authenticated;

-- Con otro rival u otra hora, lo confirmado ya no vale. La sala solo cambia con el rival: si no,
-- un equipo que ya no juega ese partido seguiría conociéndola
create function public.tournament_match_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.entry_a_id is distinct from old.entry_a_id
    or new.entry_b_id is distinct from old.entry_b_id
  then
    delete from public.tournament_rooms where match_id = new.id;
    new.ready_a_at := null;
    new.ready_b_at := null;
  elsif new.starts_at is distinct from old.starts_at then
    new.ready_a_at := null;
    new.ready_b_at := null;
  end if;
  return new;
end;
$$;

create trigger tournament_matches_changed
  before update of entry_a_id, entry_b_id, starts_at on public.tournament_matches
  for each row execute function public.tournament_match_changed();

-- Guarda los partidos que cambian a la vez. False si otro los ha cambiado desde que se leyeron:
-- sin esto, dos semifinales que acaban juntas podrían pisarse el hueco de la final
create function public.save_tournament_matches(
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
    is_forfeit = r.is_forfeit
  from jsonb_populate_recordset(null::public.tournament_matches, p_matches) r
  where m.id = r.id and m.tournament_id = p_tournament_id;
  get diagnostics v_saved = row_count;
  if v_saved <> jsonb_array_length(p_matches) then
    raise exception 'stale_matches';
  end if;
  return true;
end;
$$;

-- Sube también la revisión: el rival que reclama a la vez tiene que volver a mirar
create function public.mark_tournament_match_ready(p_match_id uuid, p_slot text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_slot is null or p_slot not in ('a', 'b') then
    raise exception 'invalid_slot';
  end if;
  update public.tournaments set matches_revision = matches_revision + 1
  where id = (select tournament_id from public.tournament_matches where id = p_match_id);
  update public.tournament_matches
  set ready_a_at = case when p_slot = 'a' then coalesce(ready_a_at, now()) else ready_a_at end,
    ready_b_at = case when p_slot = 'b' then coalesce(ready_b_at, now()) else ready_b_at end
  where id = p_match_id and status <> 'finished';
end;
$$;

revoke all on function public.tournament_match_changed() from public, anon, authenticated;
revoke all on function public.save_tournament_matches(uuid, integer, jsonb)
  from public, anon, authenticated;
revoke all on function public.mark_tournament_match_ready(uuid, text)
  from public, anon, authenticated;
grant execute on function public.save_tournament_matches(uuid, integer, jsonb) to service_role;
grant execute on function public.mark_tournament_match_ready(uuid, text) to service_role;
