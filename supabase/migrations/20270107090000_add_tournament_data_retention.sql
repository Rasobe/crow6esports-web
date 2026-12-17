-- Conservación de datos: a los 60 días de acabar un torneo se borran el chat, las salas, los avisos
-- de la campana y las capturas o repeticiones. Quedan los resultados y el registro de decisiones.

alter table public.tournaments
  add column finished_at timestamptz,
  add column data_purged_at timestamptz;

-- Los que ya están acabados cuentan desde hoy: nadie pierde datos antes de lo anunciado
update public.tournaments set finished_at = now() where status = 'finished';

create or replace function public.tournament_finished_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Reabierto y vuelto a cerrar puede tener datos nuevos: se limpiará otra vez
  if new.status = 'finished' and old.status is distinct from 'finished' then
    new.finished_at := now();
    new.data_purged_at := null;
  elsif new.status <> 'finished' then
    new.finished_at := null;
  end if;
  return new;
end;
$$;

create trigger tournament_finished_at
before update of status on public.tournaments
for each row execute function public.tournament_finished_at();

create index tournaments_retention_idx on public.tournaments (finished_at)
where finished_at is not null and data_purged_at is null;

-- Lo llama el cron con la clave de servicio, después de borrar los ficheros del almacenamiento
create function public.purge_tournament_private_data(p_tournament_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.tournament_messages
  where match_id in (select id from public.tournament_matches where tournament_id = p_tournament_id);
  delete from public.tournament_chat_mutes where tournament_id = p_tournament_id;
  delete from public.tournament_rooms where tournament_id = p_tournament_id;
  delete from public.player_notifications where tournament_id = p_tournament_id;
  update public.tournament_reports set evidence_file = null
  where tournament_id = p_tournament_id and evidence_file is not null;
  update public.tournaments set data_purged_at = now() where id = p_tournament_id;
end;
$$;

revoke all on function public.purge_tournament_private_data(uuid) from public, anon, authenticated;
grant execute on function public.purge_tournament_private_data(uuid) to service_role;
