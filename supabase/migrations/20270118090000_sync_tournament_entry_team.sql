-- La inscripción guarda una copia del equipo (nombre, tag y logo). Mientras el torneo no haya
-- terminado, esa copia sigue al equipo: si cambia su logo, su nombre o su tag, la retransmisión
-- y el cuadro lo enseñan al momento. Al terminar queda fija, como el equipo era al jugar.

create function public.sync_tournament_entry_team()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tournament_entries e
  set name = new.name, tag = new.tag, logo_file = new.logo_file
  from public.tournaments t
  where e.team_id = new.id
    and t.id = e.tournament_id
    and t.status <> 'finished';
  return new;
end;
$$;

revoke all on function public.sync_tournament_entry_team() from public, anon, authenticated;

create trigger teams_sync_tournament_entries
  after update of name, tag, logo_file on public.teams
  for each row
  when (
    old.name is distinct from new.name
    or old.tag is distinct from new.tag
    or old.logo_file is distinct from new.logo_file
  )
  execute function public.sync_tournament_entry_team();

-- Las inscripciones que ya se habían quedado atrás
update public.tournament_entries e
set name = tm.name, tag = tm.tag, logo_file = tm.logo_file
from public.teams tm, public.tournaments t
where e.team_id = tm.id
  and t.id = e.tournament_id
  and t.status <> 'finished'
  and (
    e.name is distinct from tm.name
    or e.tag is distinct from tm.tag
    or e.logo_file is distinct from tm.logo_file
  );
