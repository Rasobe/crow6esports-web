-- Ficha del jugador para el staff: notas internas, veto de los torneos y búsqueda por MMR.
-- Solo lo usa el panel con la clave de servicio, salvo los triggers, que cierran el paso a un
-- jugador vetado venga de donde venga la inscripción.

-- Notas internas: solo las lee el staff. Se borran con la cuenta del jugador
create table public.player_staff_notes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  author text not null check (char_length(author) between 3 and 254),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index player_staff_notes_user_idx on public.player_staff_notes (user_id, created_at desc);

alter table public.player_staff_notes enable row level security;
revoke all on public.player_staff_notes from anon, authenticated;

-- El veto actual, uno por jugador; los anteriores quedan en player_admin_log
create table public.player_tournament_bans (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 3 and 300),
  banned_by text not null check (char_length(banned_by) between 3 and 254),
  banned_at timestamptz not null default now(),
  -- Null: hasta que el staff lo quite
  ends_at timestamptz check (ends_at > banned_at)
);

alter table public.player_tournament_bans enable row level security;
revoke all on public.player_tournament_bans from anon, authenticated;

alter table public.player_admin_log drop constraint player_admin_log_action_check;
alter table public.player_admin_log add constraint player_admin_log_action_check
  check (action in ('profile', 'ranks', 'review', 'ban', 'unban'));

alter table public.player_notifications drop constraint player_notifications_kind_check;
alter table public.player_notifications add constraint player_notifications_kind_check
  check (kind in (
    'check_in_open', 'match_ready', 'result_reported', 'call_taken',
    'rank_verified', 'rank_rejected', 'announcement', 'tournament_ban'
  ));

-- Pone el veto o cambia el que ya tiene
create function public.admin_set_player_ban(
  p_user_id uuid,
  p_reason text,
  p_ends_at timestamptz,
  p_actor text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where user_id = p_user_id) then
    return 'not_found';
  end if;
  insert into public.player_tournament_bans (user_id, reason, banned_by, ends_at)
  values (p_user_id, p_reason, p_actor, p_ends_at)
  on conflict (user_id) do update
    set reason = excluded.reason, banned_by = excluded.banned_by, banned_at = now(),
      ends_at = excluded.ends_at;
  insert into public.player_admin_log (user_id, actor, action, details)
  values (p_user_id, p_actor, 'ban', jsonb_build_object('reason', p_reason, 'ends_at', p_ends_at));
  return 'saved';
end;
$$;

create function public.admin_lift_player_ban(p_user_id uuid, p_actor text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.player_tournament_bans where user_id = p_user_id;
  if not found then
    return 'not_found';
  end if;
  insert into public.player_admin_log (user_id, actor, action) values (p_user_id, p_actor, 'unban');
  return 'saved';
end;
$$;

-- Vetado para un torneo si el veto sigue en pie cuando empieza: quien lo cumple antes puede
-- inscribirse ya
create function public.tournament_player_banned(p_tournament_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.player_tournament_bans b
    join public.tournaments t on t.id = p_tournament_id
    where b.user_id = p_user_id
      and (b.ends_at is null or b.ends_at > greatest(now(), t.starts_at))
  );
$$;

-- Ningún vetado entra en un roster: ni al inscribirse, ni al cambiarlo, ni al recuperar el staff
-- una inscripción rechazada
create function public.tournament_player_not_banned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_active and public.tournament_player_banned(new.tournament_id, new.user_id) then
    raise exception 'player_banned';
  end if;
  return new;
end;
$$;

create trigger tournament_player_not_banned
  before insert or update of is_active on public.tournament_entry_players
  for each row execute function public.tournament_player_not_banned();

-- Quien ya estaba inscrito al vetarlo no puede hacer el check-in: su equipo tiene que cambiarlo
-- antes. Al staff (la clave de servicio, sin auth.uid()) no se le corta
create function public.tournament_check_in_not_banned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and exists (
    select 1 from public.tournament_entry_players p
    where p.entry_id = new.id and p.is_active
      and public.tournament_player_banned(p.tournament_id, p.user_id)
  ) then
    raise exception 'player_banned';
  end if;
  return new;
end;
$$;

create trigger tournament_check_in_not_banned
  before update of checked_in_at on public.tournament_entries
  for each row
  when (old.checked_in_at is null and new.checked_in_at is not null)
  execute function public.tournament_check_in_not_banned();

-- El listado del panel: qué jugadores salen y en qué orden, con el total. Con un modo o un rango
-- de MMR, solo quien tiene un peak que lo cumple; sin modo vale cualquiera
create function public.admin_search_players(
  p_query text,
  p_status text,
  p_playlist text,
  p_min_mmr integer,
  p_max_mmr integer,
  p_sort text,
  p_limit integer,
  p_offset integer
)
returns table (user_id uuid, total bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id, count(*) over ()
  from public.profiles p
  left join public.rank_reviews v on v.user_id = p.user_id
  left join lateral (
    select max(r.mmr) as mmr, count(*) as found
    from public.profile_ranks r
    where r.user_id = p.user_id
      and (p_playlist is null or r.playlist = p_playlist)
      and (p_min_mmr is null or r.mmr >= p_min_mmr)
      and (p_max_mmr is null or r.mmr <= p_max_mmr)
  ) peak on true
  where (
      p_query = ''
      or strpos(lower(p.display_name), lower(p_query)) > 0
      or p.public_id = lower(p_query)
    )
    and case p_status
      when 'all' then true
      when 'none' then v.user_id is null
      when 'banned' then exists (
        select 1 from public.player_tournament_bans b
        where b.user_id = p.user_id and (b.ends_at is null or b.ends_at > now())
      )
      else v.status = p_status
    end
    and (
      (p_playlist is null and p_min_mmr is null and p_max_mmr is null)
      or peak.found > 0
    )
  order by
    case when p_sort = 'mmr' then peak.mmr end desc nulls last,
    p.created_at desc,
    p.user_id
  limit p_limit offset p_offset;
$$;

revoke all on function public.admin_set_player_ban(uuid, text, timestamptz, text)
  from public, anon, authenticated;
revoke all on function public.admin_lift_player_ban(uuid, text) from public, anon, authenticated;
revoke all on function public.tournament_player_banned(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.tournament_player_not_banned() from public, anon, authenticated;
revoke all on function public.tournament_check_in_not_banned() from public, anon, authenticated;
revoke all on function public.admin_search_players(
  text, text, text, integer, integer, text, integer, integer
) from public, anon, authenticated;
grant execute on function public.admin_set_player_ban(uuid, text, timestamptz, text)
  to service_role;
grant execute on function public.admin_lift_player_ban(uuid, text) to service_role;
grant execute on function public.admin_search_players(
  text, text, text, integer, integer, text, integer, integer
) to service_role;
