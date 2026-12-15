-- Avisos de Discord a los jugadores (check-in abierto, partido listo, resultado del rival).
-- Cada uno se apunta antes de enviarlo: así sale una sola vez aunque lo pidan a la vez una acción
-- de un equipo, el panel y la tarea programada.
create table public.tournament_player_notices (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  key text not null check (char_length(key) between 1 and 200),
  sent_at timestamptz not null default now(),
  primary key (tournament_id, key)
);

alter table public.tournament_player_notices enable row level security;
revoke all on public.tournament_player_notices from anon, authenticated;

-- El id de Discord de cada jugador activo, para mencionarlo. Vive en auth.identities, que solo
-- puede leer el servidor.
create or replace function public.tournament_discord_ids(p_tournament_id uuid)
returns table (entry_id uuid, discord_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select players.entry_id, identities.provider_id
  from public.tournament_entry_players players
  join auth.identities identities
    on identities.user_id = players.user_id and identities.provider = 'discord'
  where players.tournament_id = p_tournament_id and players.is_active;
$$;

revoke all on function public.tournament_discord_ids(uuid) from public, anon, authenticated;
grant execute on function public.tournament_discord_ids(uuid) to service_role;
