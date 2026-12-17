-- Panel de jugadores para el staff: el rol "admin" y lo que el staff cambia de un jugador, con
-- quién y cuándo. Todo pasa por funciones que solo puede llamar la clave de servicio (el panel),
-- y cada una guarda el cambio y su registro a la vez: o se guarda todo o nada.

alter table public.admin_staff drop constraint admin_staff_role_check;
alter table public.admin_staff
  add constraint admin_staff_role_check check (role in ('tournaments', 'admin'));

-- Se borra con la cuenta del jugador: no queda nada suyo cuando se va
create table public.player_admin_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  actor text not null check (char_length(actor) between 3 and 254),
  action text not null check (action in ('profile', 'ranks', 'review')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index player_admin_log_user_idx on public.player_admin_log (user_id, created_at desc);

alter table public.player_admin_log enable row level security;
revoke all on public.player_admin_log from anon, authenticated;

-- Nombre y RL Tracker. Cambiar el Tracker devuelve la verificación a pendiente (lo hace el
-- trigger de siempre): el staff la verifica después desde la misma ficha.
create function public.admin_update_player_profile(
  p_user_id uuid,
  p_display_name text,
  p_tracker_url text,
  p_actor text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.profiles%rowtype;
begin
  select * into v_old from public.profiles where user_id = p_user_id for update;
  if not found then
    return 'not_found';
  end if;
  if v_old.display_name is not distinct from p_display_name
    and v_old.tracker_url is not distinct from p_tracker_url then
    return 'saved';
  end if;

  update public.profiles
  set display_name = p_display_name, tracker_url = p_tracker_url, updated_at = now()
  where user_id = p_user_id;

  insert into public.player_admin_log (user_id, actor, action, details)
  values (p_user_id, p_actor, 'profile', jsonb_build_object(
    'before', jsonb_build_object('display_name', v_old.display_name, 'tracker_url', v_old.tracker_url),
    'after', jsonb_build_object('display_name', p_display_name, 'tracker_url', p_tracker_url)
  ));
  return 'saved';
end;
$$;

-- Los peaks a mano: [{playlist, rank, mmr}]. Los modos que no vienen se borran. Con p_verify
-- quedan verificados por quien los cambia (el staff los ha comprobado al escribirlos).
create function public.admin_update_player_ranks(
  p_user_id uuid,
  p_ranks jsonb,
  p_actor text,
  p_verify boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
begin
  if not exists (select 1 from public.profiles where user_id = p_user_id) then
    return 'not_found';
  end if;

  select coalesce(
    jsonb_agg(jsonb_build_object('playlist', playlist, 'rank', rank, 'mmr', mmr) order by playlist),
    '[]'::jsonb
  )
  into v_before
  from public.profile_ranks where user_id = p_user_id;

  delete from public.profile_ranks
  where user_id = p_user_id
    and playlist not in (select r ->> 'playlist' from jsonb_array_elements(p_ranks) r);

  insert into public.profile_ranks (user_id, playlist, rank, mmr, updated_at)
  select p_user_id, r ->> 'playlist', r ->> 'rank', (r ->> 'mmr')::integer, now()
  from jsonb_array_elements(p_ranks) r
  on conflict (user_id, playlist) do update
    set rank = excluded.rank, mmr = excluded.mmr, updated_at = now()
    where public.profile_ranks.rank is distinct from excluded.rank
      or public.profile_ranks.mmr is distinct from excluded.mmr;

  if p_verify and jsonb_array_length(p_ranks) > 0 then
    -- Si ese Tracker ya está verificado en otro perfil, el índice único lo impide y no se
    -- guarda nada (la excepción deshace también los rangos)
    insert into public.rank_reviews (user_id, status, submitted_at, reviewed_at, reviewed_by)
    values (p_user_id, 'verified', now(), now(), p_actor)
    on conflict (user_id) do update
      set status = 'verified', reviewed_at = now(), reviewed_by = p_actor, reason = null,
        reminded_at = null;
  end if;

  insert into public.player_admin_log (user_id, actor, action, details)
  values (p_user_id, p_actor, 'ranks', jsonb_build_object(
    'before', v_before, 'after', p_ranks, 'verified', p_verify
  ));
  return 'saved';
end;
$$;

-- El estado de la verificación a mano, también para volverla a pendiente o quitarla.
create function public.admin_set_player_review(
  p_user_id uuid,
  p_status text,
  p_reason text,
  p_actor text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before text;
begin
  if p_status not in ('pending', 'verified', 'rejected') then
    raise exception 'invalid_status';
  end if;
  if not exists (select 1 from public.profile_ranks where user_id = p_user_id) then
    return 'no_ranks';
  end if;

  select status into v_before from public.rank_reviews where user_id = p_user_id;

  insert into public.rank_reviews (user_id, status, submitted_at, reviewed_at, reviewed_by, reason)
  values (
    p_user_id, p_status, now(),
    case when p_status = 'pending' then null else now() end,
    case when p_status = 'pending' then null else p_actor end,
    case when p_status = 'rejected' then p_reason end
  )
  on conflict (user_id) do update
    set status = excluded.status,
      submitted_at = case when excluded.status = 'pending' then now()
        else public.rank_reviews.submitted_at end,
      reviewed_at = excluded.reviewed_at,
      reviewed_by = excluded.reviewed_by,
      reason = excluded.reason,
      reminded_at = null;

  insert into public.player_admin_log (user_id, actor, action, details)
  values (p_user_id, p_actor, 'review', jsonb_build_object(
    'before', v_before, 'after', p_status, 'reason', case when p_status = 'rejected' then p_reason end
  ));
  return 'saved';
end;
$$;

revoke all on function public.admin_update_player_profile(uuid, text, text, text)
  from public, anon, authenticated;
revoke all on function public.admin_update_player_ranks(uuid, jsonb, text, boolean)
  from public, anon, authenticated;
revoke all on function public.admin_set_player_review(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_update_player_profile(uuid, text, text, text) to service_role;
grant execute on function public.admin_update_player_ranks(uuid, jsonb, text, boolean) to service_role;
grant execute on function public.admin_set_player_review(uuid, text, text, text) to service_role;
