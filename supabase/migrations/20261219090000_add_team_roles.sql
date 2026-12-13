-- Roles en los equipos: además del dueño (teams.captain_id), hasta 2 managers que gestionan el
-- equipo, y cualquiera puede ser staff que no juega (hasta 2 por equipo, aparte de los 8
-- jugadores). Titulares y suplentes no se guardan aquí: se eligen al inscribirse en cada torneo.

alter table public.team_members
  add column is_manager boolean not null default false,
  add column plays boolean not null default true;

-- Dueño o manager; si no, corta con un código que la web traduce
create function public.team_assert_manager(p_team_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.teams where id = p_team_id and captain_id = (select auth.uid())
  ) and not exists (
    select 1 from public.team_members
    where team_id = p_team_id and user_id = (select auth.uid()) and is_manager
  ) then
    raise exception 'not_manager';
  end if;
end;
$$;

revoke all on function public.team_assert_manager(uuid) from public;

-- El dueño solo: lo que antes era "capitán"
create or replace function public.team_assert_captain(p_team_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.teams where id = p_team_id and captain_id = (select auth.uid())
  ) then
    raise exception 'not_owner';
  end if;
end;
$$;

create or replace function public.update_team(p_team_id uuid, p_name text, p_tag text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.team_assert_manager(p_team_id);
  if exists (
    select 1 from public.teams where lower(name) = lower(btrim(p_name)) and id <> p_team_id
  ) then
    raise exception 'name_taken';
  end if;
  update public.teams set name = btrim(p_name), tag = upper(p_tag) where id = p_team_id;
end;
$$;

create or replace function public.set_team_logo(p_team_id uuid, p_logo_file text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.team_assert_manager(p_team_id);
  update public.teams set logo_file = p_logo_file where id = p_team_id;
end;
$$;

create or replace function public.team_invite_token(p_team_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.team_assert_manager(p_team_id);
  return (select token from public.team_invites where team_id = p_team_id);
end;
$$;

create or replace function public.regenerate_team_invite(p_team_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := public.team_new_token();
begin
  perform public.team_assert_manager(p_team_id);
  update public.team_invites set token = v_token, created_at = now() where team_id = p_team_id;
  return v_token;
end;
$$;

-- Quien entra por invitación juega; las 8 plazas son de jugadores (el staff va aparte)
create or replace function public.join_team(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_team uuid;
begin
  if v_user is null then
    raise exception 'login_required';
  end if;
  select team_id into v_team from public.team_invites where token = p_token;
  if v_team is null then
    raise exception 'invalid_invite';
  end if;
  if not exists (select 1 from public.profiles where user_id = v_user) then
    raise exception 'no_profile';
  end if;
  if exists (select 1 from public.team_members where team_id = v_team and user_id = v_user) then
    raise exception 'already_member';
  end if;
  if (select count(*) from public.team_members where team_id = v_team and plays) >= 8 then
    raise exception 'team_full';
  end if;
  if (select count(*) from public.team_members where user_id = v_user) >= 10 then
    raise exception 'too_many_memberships';
  end if;
  insert into public.team_members (team_id, user_id) values (v_team, v_user);
  return v_team;
end;
$$;

-- El dueño saca a cualquiera; un manager, solo a quien no es dueño ni manager
create or replace function public.remove_team_member(p_team_id uuid, p_public_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
  v_member uuid;
  v_owner uuid;
begin
  perform public.team_assert_manager(p_team_id);
  select captain_id into v_owner from public.teams where id = p_team_id;
  select p.user_id into v_member
  from public.profiles p
  join public.team_members m on m.user_id = p.user_id and m.team_id = p_team_id
  where p.public_id = p_public_id;
  if v_member is null or v_member = v_caller or v_member = v_owner then
    raise exception 'invalid_member';
  end if;
  if v_caller <> v_owner and exists (
    select 1 from public.team_members
    where team_id = p_team_id and user_id = v_member and is_manager
  ) then
    raise exception 'not_owner';
  end if;
  delete from public.team_members where team_id = p_team_id and user_id = v_member;
end;
$$;

-- Al pasar la propiedad, el dueño anterior se queda como manager si hay hueco
create or replace function public.transfer_team_captain(p_team_id uuid, p_public_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
  v_member uuid;
begin
  perform public.team_assert_captain(p_team_id);
  select p.user_id into v_member
  from public.profiles p
  join public.team_members m on m.user_id = p.user_id and m.team_id = p_team_id
  where p.public_id = p_public_id;
  if v_member is null or v_member = v_caller then
    raise exception 'invalid_member';
  end if;
  update public.teams set captain_id = v_member where id = p_team_id;
  update public.team_members set is_manager = false
  where team_id = p_team_id and user_id = v_member;
  update public.team_members set is_manager = (
    select count(*) < 2 from public.team_members
    where team_id = p_team_id and is_manager and user_id <> v_caller
  )
  where team_id = p_team_id and user_id = v_caller;
end;
$$;

-- Solo el dueño nombra o quita managers (hasta 2)
create function public.set_team_manager(p_team_id uuid, p_public_id text, p_is_manager boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member uuid;
begin
  perform public.team_assert_captain(p_team_id);
  select p.user_id into v_member
  from public.profiles p
  join public.team_members m on m.user_id = p.user_id and m.team_id = p_team_id
  where p.public_id = p_public_id;
  if v_member is null or v_member = (select auth.uid()) then
    raise exception 'invalid_member';
  end if;
  if p_is_manager and (
    select count(*) from public.team_members
    where team_id = p_team_id and is_manager and user_id <> v_member
  ) >= 2 then
    raise exception 'too_many_managers';
  end if;
  update public.team_members set is_manager = p_is_manager
  where team_id = p_team_id and user_id = v_member;
end;
$$;

-- Jugador o staff. El dueño cambia a cualquiera; un manager, a todos menos al dueño
create function public.set_team_member_plays(p_team_id uuid, p_public_id text, p_plays boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member uuid;
  v_owner uuid;
begin
  perform public.team_assert_manager(p_team_id);
  select captain_id into v_owner from public.teams where id = p_team_id;
  select p.user_id into v_member
  from public.profiles p
  join public.team_members m on m.user_id = p.user_id and m.team_id = p_team_id
  where p.public_id = p_public_id;
  if v_member is null then
    raise exception 'invalid_member';
  end if;
  if v_member = v_owner and v_owner <> (select auth.uid()) then
    raise exception 'not_owner';
  end if;
  if (select plays from public.team_members where team_id = p_team_id and user_id = v_member)
    = p_plays then
    return;
  end if;
  if p_plays and (
    select count(*) from public.team_members where team_id = p_team_id and plays
  ) >= 8 then
    raise exception 'team_full';
  end if;
  if not p_plays and (
    select count(*) from public.team_members where team_id = p_team_id and not plays
  ) >= 2 then
    raise exception 'staff_full';
  end if;
  update public.team_members set plays = p_plays
  where team_id = p_team_id and user_id = v_member;
end;
$$;

-- Las lecturas pasan a devolver el rol de cada uno; cambian sus columnas, así que se rehacen
drop function public.team_roster(uuid);
drop function public.my_teams();
drop function public.player_teams(text);

create function public.team_roster(p_team_id uuid)
returns table (
  public_id text,
  display_name text,
  avatar_url text,
  role text,
  plays boolean,
  joined_at timestamptz,
  ranks jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    pr.public_id,
    pr.display_name,
    pr.avatar_url,
    case
      when t.captain_id = m.user_id then 'owner'
      when m.is_manager then 'manager'
      else 'member'
    end,
    m.plays,
    m.joined_at,
    coalesce(
      jsonb_agg(
        jsonb_build_object('playlist', r.playlist, 'rank', r.rank, 'updated_at', r.updated_at)
      ) filter (where r.user_id is not null),
      '[]'::jsonb
    )
  from public.team_members m
  join public.teams t on t.id = m.team_id
  join public.profiles pr on pr.user_id = m.user_id
  left join public.profile_ranks r on r.user_id = m.user_id
  where m.team_id = p_team_id
  group by pr.user_id, pr.public_id, pr.display_name, pr.avatar_url, t.captain_id, m.user_id,
    m.is_manager, m.plays, m.joined_at
  order by t.captain_id = m.user_id desc, m.is_manager desc, m.joined_at;
$$;

create function public.my_teams()
returns table (id uuid, name text, tag text, logo_file text, role text, members integer)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.name, t.tag, t.logo_file,
    case
      when t.captain_id = m.user_id then 'owner'
      when m.is_manager then 'manager'
      else 'member'
    end,
    (select count(*)::integer from public.team_members c where c.team_id = t.id)
  from public.team_members m
  join public.teams t on t.id = m.team_id
  where m.user_id = (select auth.uid())
  order by t.name;
$$;

create function public.player_teams(p_public_id text)
returns table (id uuid, name text, tag text, logo_file text, role text)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.name, t.tag, t.logo_file,
    case
      when t.captain_id = p.user_id then 'owner'
      when m.is_manager then 'manager'
      else 'member'
    end
  from public.profiles p
  join public.team_members m on m.user_id = p.user_id
  join public.teams t on t.id = m.team_id
  where p.public_id = p_public_id
  order by t.name;
$$;

-- La invitación cuenta solo jugadores: son las plazas que quedan
create or replace function public.team_invite_preview(p_token text)
returns table (team_id uuid, name text, tag text, logo_file text, members integer)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.name, t.tag, t.logo_file,
    (select count(*)::integer from public.team_members m where m.team_id = t.id and m.plays)
  from public.team_invites i
  join public.teams t on t.id = i.team_id
  where i.token = p_token;
$$;

revoke all on function public.set_team_manager(uuid, text, boolean) from public;
revoke all on function public.set_team_member_plays(uuid, text, boolean) from public;
revoke all on function public.team_roster(uuid) from public;
revoke all on function public.my_teams() from public;
revoke all on function public.player_teams(text) from public;

grant execute on function public.set_team_manager(uuid, text, boolean) to authenticated;
grant execute on function public.set_team_member_plays(uuid, text, boolean) to authenticated;
grant execute on function public.team_roster(uuid) to anon, authenticated;
grant execute on function public.my_teams() to authenticated;
grant execute on function public.player_teams(text) to anon, authenticated;
