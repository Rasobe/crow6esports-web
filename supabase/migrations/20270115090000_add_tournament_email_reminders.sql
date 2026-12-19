-- Recordatorios por correo de los torneos en los que juega cada uno. Son opcionales y vienen
-- desactivados: solo recibe correos quien los activa en su cuenta. El valor es el idioma en el
-- que los quiere; null significa que no quiere ninguno.
alter table public.profiles
  add column reminder_locale text check (reminder_locale is null or reminder_locale in ('es', 'en'));

-- Lo que ya se ha enviado a cada persona, para no mandar el mismo recordatorio dos veces.
create table public.tournament_reminder_log (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('day_before', 'check_in_open')),
  sent_at timestamptz not null default now(),
  primary key (tournament_id, user_id, kind)
);

-- Sin políticas: solo el servidor (service role) lee y escribe
alter table public.tournament_reminder_log enable row level security;
revoke all on public.tournament_reminder_log from anon, authenticated;

-- Los jugadores activos de esas inscripciones que han activado los recordatorios y aún no han
-- recibido este, con su correo. Solo la llama el servidor: el correo no sale de aquí.
create function public.tournament_reminder_recipients(
  p_tournament_id uuid,
  p_entry_ids uuid[],
  p_kind text
)
returns table (user_id uuid, email text, locale text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct players.user_id, users.email::text, profiles.reminder_locale
  from public.tournament_entry_players players
  join public.profiles profiles
    on profiles.user_id = players.user_id and profiles.reminder_locale is not null
  join auth.users users
    on users.id = players.user_id and users.email is not null and users.email <> ''
  where players.tournament_id = p_tournament_id
    and players.entry_id = any (p_entry_ids)
    and players.is_active
    and not exists (
      select 1 from public.tournament_reminder_log log
      where log.tournament_id = p_tournament_id
        and log.user_id = players.user_id
        and log.kind = p_kind
    );
$$;

revoke all on function public.tournament_reminder_recipients(uuid, uuid[], text)
  from public, anon, authenticated;
grant execute on function public.tournament_reminder_recipients(uuid, uuid[], text)
  to service_role;
