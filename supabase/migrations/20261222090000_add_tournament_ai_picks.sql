-- Predicción de la IA para el cuadro de un torneo: el ganador previsto de cada partido.
-- Se guarda una sola vez y no se puede rehacer; al borrar los partidos desaparece con ellos.

alter table public.tournament_matches
  add column ai_winner_id uuid references public.tournament_entries (id) on delete set null;

-- `p_picks` es {id del partido: id de la inscripción}. False si ya hay predicción o el cuadro
-- ha empezado
create function public.save_tournament_ai_picks(p_tournament_id uuid, p_picks jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_saved integer;
begin
  select status into v_status from public.tournaments where id = p_tournament_id for update;
  if v_status is distinct from 'live' or exists (
    select 1 from public.tournament_matches
    where tournament_id = p_tournament_id and side <> 'swiss'
      and (ai_winner_id is not null or score_a is not null)
  ) then
    return false;
  end if;

  update public.tournament_matches m
  set ai_winner_id = e.id
  from jsonb_each_text(p_picks) pick
  join public.tournament_entries e
    on e.id = pick.value::uuid and e.tournament_id = p_tournament_id
  where m.id = pick.key::uuid and m.tournament_id = p_tournament_id and m.side <> 'swiss';
  get diagnostics v_saved = row_count;

  -- El cuadro se ha vuelto a generar mientras la IA pensaba: no se guarda nada
  if v_saved <> (select count(*) from jsonb_object_keys(p_picks)) then
    raise exception 'stale_picks';
  end if;
  return true;
end;
$$;

revoke all on function public.save_tournament_ai_picks(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_tournament_ai_picks(uuid, jsonb) to service_role;
