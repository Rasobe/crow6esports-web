-- Rangos verificados a mano. El jugador declara su peak y su MMR en cada modo, enlazando su
-- perfil de RL Tracker; el staff lo comprueba ahí y lo verifica o lo rechaza. Para inscribirse
-- en un torneo hace falta estar verificado.

-- El rango de cada modo pasa a ser el peak, con su MMR. Los rangos de antes se quedan sin MMR.
alter table public.profile_ranks
  add column mmr integer check (mmr is null or mmr between 0 and 3000);

-- La revisión de cada jugador. El jugador la lee pero no la escribe: la cambian los disparadores
-- (al tocar su enlace o sus rangos) y el servidor con la clave de servicio (el staff).
create table public.rank_reviews (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  status text not null check (status in ('pending', 'verified', 'rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text,
  reason text check (reason is null or char_length(reason) <= 300),
  -- Último recordatorio al staff de que sigue pendiente
  reminded_at timestamptz
);

create index rank_reviews_pending_idx on public.rank_reviews (submitted_at)
  where status = 'pending';

alter table public.rank_reviews enable row level security;
revoke all on public.rank_reviews from anon, authenticated;
grant select on public.rank_reviews to authenticated;

create policy "users read their own rank review" on public.rank_reviews
  for select to authenticated using ((select auth.uid()) = user_id);

-- Cualquier cambio en lo que hay que comprobar vuelve a dejarlo pendiente. Lo que se verifica son
-- los peaks: sin ninguno no hay nada que revisar y la revisión se borra.
create function public.rank_review_reset(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Al borrar la cuenta, la revisión se va con el perfil
  if not exists (select 1 from public.profiles where user_id = p_user_id) then
    return;
  end if;
  if not exists (select 1 from public.profile_ranks where user_id = p_user_id) then
    delete from public.rank_reviews where user_id = p_user_id;
    return;
  end if;
  insert into public.rank_reviews (user_id, status, submitted_at)
  values (p_user_id, 'pending', now())
  on conflict (user_id) do update
    set status = 'pending', submitted_at = now(), reviewed_at = null, reviewed_by = null,
      reason = null, reminded_at = null;
end;
$$;

revoke all on function public.rank_review_reset(uuid) from public, anon, authenticated;

create function public.rank_review_on_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.rank_review_reset(new.user_id);
  return null;
end;
$$;

create trigger rank_review_on_profile
  after update of tracker_url on public.profiles
  for each row
  when (old.tracker_url is distinct from new.tracker_url)
  execute function public.rank_review_on_profile();

create function public.rank_review_on_ranks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.rank is not distinct from new.rank
    and old.mmr is not distinct from new.mmr then
    return null;
  end if;
  perform public.rank_review_reset(coalesce(new.user_id, old.user_id));
  return null;
end;
$$;

create trigger rank_review_on_ranks
  after insert or update or delete on public.profile_ranks
  for each row
  execute function public.rank_review_on_ranks();

-- Lo que ya había declarado alguien queda pendiente de revisar
insert into public.rank_reviews (user_id, status, submitted_at)
select p.user_id, 'pending', now()
from public.profiles p
where exists (select 1 from public.profile_ranks r where r.user_id = p.user_id)
on conflict (user_id) do nothing;

-- Perfil público: el MMR de cada modo y el estado de la revisión ---------------------------------

drop function public.player_public_ranks(text);

create function public.player_public_ranks(p_public_id text)
returns table (playlist text, rank text, mmr integer, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.playlist, r.rank, r.mmr, r.updated_at
  from public.profile_ranks r
  join public.profiles pr on pr.user_id = r.user_id
  where pr.public_id = p_public_id
  order by r.playlist;
$$;

create function public.player_public_rank_status(p_public_id text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select rv.status
  from public.rank_reviews rv
  join public.profiles pr on pr.user_id = rv.user_id
  where pr.public_id = p_public_id;
$$;

revoke all on function public.player_public_ranks(text) from public;
revoke all on function public.player_public_rank_status(text) from public;
grant execute on function public.player_public_ranks(text) to anon, authenticated;
grant execute on function public.player_public_rank_status(text) to anon, authenticated;

-- El Discord de un jugador, para avisarle de la revisión. Solo el servidor.
create function public.player_discord_id(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select provider_id from auth.identities
  where user_id = p_user_id and provider = 'discord'
  limit 1;
$$;

revoke all on function public.player_discord_id(uuid) from public, anon, authenticated;
grant execute on function public.player_discord_id(uuid) to service_role;

-- Torneos: solo se inscriben jugadores verificados ------------------------------------------------

-- Las inscripciones de antes siguen como estaban, aunque cambien su roster
alter table public.tournament_entries
  add column requires_verified_ranks boolean not null default true;
update public.tournament_entries set requires_verified_ranks = false;

-- Un solo sitio para inscribirse en solitario, inscribir un equipo y cambiar el roster. Lo que
-- hace el servidor con la clave de servicio (staff, equipos de prueba) no se comprueba.
create function public.tournament_player_must_be_verified()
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
    select 1 from public.tournament_entries
    where id = new.entry_id and requires_verified_ranks
  ) and not exists (
    select 1 from public.rank_reviews where user_id = new.user_id and status = 'verified'
  ) then
    raise exception 'not_verified';
  end if;
  return new;
end;
$$;

create trigger tournament_player_must_be_verified
  before insert on public.tournament_entry_players
  for each row
  execute function public.tournament_player_must_be_verified();
