-- Fecha límite de inscripción, opcional. Pasada la hora nadie se inscribe ni cambia sus jugadores,
-- aunque el torneo siga en `registration` hasta que el staff abra el check-in. Los torneos que ya
-- existen se quedan sin límite (null) y no cambian.

alter table public.tournaments add column registration_closes_at timestamptz;

-- Inscribirse y cambiar el roster insertan aquí, así que una sola comprobación cubre los dos: si
-- falla, se deshace la inscripción entera. Como el rango máximo, lo que hace el servidor con la
-- clave de servicio (cambios de roster del staff, equipos de prueba) no se comprueba.
create function public.tournament_player_before_deadline()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if exists (
    select 1 from public.tournaments
    where id = new.tournament_id and registration_closes_at <= now()
  ) then
    raise exception 'registration_closed';
  end if;
  return new;
end;
$$;

revoke all on function public.tournament_player_before_deadline() from public, anon, authenticated;

create trigger tournament_player_before_deadline
  before insert on public.tournament_entry_players
  for each row
  execute function public.tournament_player_before_deadline();
