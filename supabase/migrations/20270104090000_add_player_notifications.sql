-- Avisos en la web (la campana de la cabecera). La web es la fuente: Discord es solo un extra.
-- Cada jugador lee los suyos con su sesión; los escribe el servidor con la clave de servicio.

create table public.player_notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Evita repetir el mismo aviso a la misma persona
  key text not null check (char_length(key) <= 200),
  kind text not null check (kind in ('check_in_open', 'match_ready', 'result_reported', 'call_taken')),
  tournament_id uuid references public.tournaments (id) on delete cascade,
  -- Lo que hace falta para escribir el texto en el idioma de quien lo lee
  data jsonb not null default '{}'::jsonb,
  -- Ruta sin idioma, como "/tournaments/copa/m/3"
  link_path text check (link_path is null or link_path ~ '^/[a-z0-9/_-]*$'),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (user_id, key)
);

create index player_notifications_user_idx on public.player_notifications (user_id, id desc);

alter table public.player_notifications enable row level security;
revoke all on public.player_notifications from anon, authenticated;
grant select on public.player_notifications to authenticated;

create policy "player_notifications_select_own"
  on public.player_notifications for select to authenticated
  using (user_id = (select auth.uid()));

create function public.mark_my_notifications_read()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.player_notifications
  set read_at = now()
  where user_id = (select auth.uid()) and read_at is null;
$$;

-- Reparte cada aviso entre los jugadores activos de sus inscripciones. `p_notices` es una lista de
-- objetos { key, kind, entry_ids, data, link_path }. Lo ya avisado no se repite
create function public.deliver_tournament_notifications(p_tournament_id uuid, p_notices jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.player_notifications (user_id, key, kind, tournament_id, data, link_path)
  select distinct on (players.user_id, notice->>'key')
    players.user_id, notice->>'key', notice->>'kind', p_tournament_id,
    coalesce(notice->'data', '{}'::jsonb), notice->>'link_path'
  from jsonb_array_elements(p_notices) notice
  cross join lateral jsonb_array_elements_text(notice->'entry_ids') entry(id)
  join public.tournament_entry_players players
    on players.entry_id = entry.id::uuid
    and players.tournament_id = p_tournament_id
    and players.is_active
  on conflict (user_id, key) do nothing;
$$;

revoke all on function public.mark_my_notifications_read() from public, anon;
revoke all on function public.deliver_tournament_notifications(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.mark_my_notifications_read() to authenticated;
grant execute on function public.deliver_tournament_notifications(uuid, jsonb) to service_role;
