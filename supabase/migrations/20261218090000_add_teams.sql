-- Equipos de la comunidad: los crea cualquier jugador con perfil, que queda como capitán, e
-- invita a los demás con un enlace. Se leen en público; se escriben solo con las funciones de
-- abajo, que comprueban permisos y límites en un mismo sitio. El token de invitación vive en su
-- propia tabla, sin políticas: solo el capitán lo ve, a través de team_invite_token.

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 2 and 32),
  tag text not null check (tag ~ '^[A-Z0-9]{2,6}$'),
  logo_file text check (logo_file ~ '^[0-9a-f-]{36}-[0-9]+\.png$'),
  captain_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create unique index teams_name_key on public.teams (lower(name));

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create index team_members_user_idx on public.team_members (user_id);

create table public.team_invites (
  team_id uuid primary key references public.teams (id) on delete cascade,
  token text not null unique check (token ~ '^[a-f0-9]{16}$'),
  created_at timestamptz not null default now()
);

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;

create policy "anyone reads teams" on public.teams for select using (true);
create policy "anyone reads team members" on public.team_members for select using (true);

create function public.team_new_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select substr(md5(gen_random_uuid()::text || gen_random_uuid()::text), 1, 16);
$$;

revoke all on function public.team_new_token() from public;

-- Comprueba que quien llama es el capitán; si no, corta con un código que la web traduce
create function public.team_assert_captain(p_team_id uuid)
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
    raise exception 'not_captain';
  end if;
end;
$$;

revoke all on function public.team_assert_captain(uuid) from public;

create function public.create_team(p_name text, p_tag text)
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
  if not exists (select 1 from public.profiles where user_id = v_user) then
    raise exception 'no_profile';
  end if;
  if (select count(*) from public.teams where captain_id = v_user) >= 5 then
    raise exception 'too_many_teams';
  end if;
  if (select count(*) from public.team_members where user_id = v_user) >= 10 then
    raise exception 'too_many_memberships';
  end if;
  if exists (select 1 from public.teams where lower(name) = lower(btrim(p_name))) then
    raise exception 'name_taken';
  end if;

  insert into public.teams (name, tag, captain_id)
  values (btrim(p_name), upper(p_tag), v_user)
  returning id into v_team;
  insert into public.team_members (team_id, user_id) values (v_team, v_user);
  insert into public.team_invites (team_id, token) values (v_team, public.team_new_token());
  return v_team;
end;
$$;

create function public.update_team(p_team_id uuid, p_name text, p_tag text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.team_assert_captain(p_team_id);
  if exists (
    select 1 from public.teams where lower(name) = lower(btrim(p_name)) and id <> p_team_id
  ) then
    raise exception 'name_taken';
  end if;
  update public.teams set name = btrim(p_name), tag = upper(p_tag) where id = p_team_id;
end;
$$;

create function public.set_team_logo(p_team_id uuid, p_logo_file text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.team_assert_captain(p_team_id);
  update public.teams set logo_file = p_logo_file where id = p_team_id;
end;
$$;

create function public.team_invite_token(p_team_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.team_assert_captain(p_team_id);
  return (select token from public.team_invites where team_id = p_team_id);
end;
$$;

create function public.regenerate_team_invite(p_team_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := public.team_new_token();
begin
  perform public.team_assert_captain(p_team_id);
  update public.team_invites set token = v_token, created_at = now() where team_id = p_team_id;
  return v_token;
end;
$$;

-- Lo que enseña la página de invitación antes de aceptar; un token que no existe no devuelve nada
create function public.team_invite_preview(p_token text)
returns table (team_id uuid, name text, tag text, logo_file text, members integer)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.name, t.tag, t.logo_file,
    (select count(*)::integer from public.team_members m where m.team_id = t.id)
  from public.team_invites i
  join public.teams t on t.id = i.team_id
  where i.token = p_token;
$$;

create function public.join_team(p_token text)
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
  if (select count(*) from public.team_members where team_id = v_team) >= 8 then
    raise exception 'team_full';
  end if;
  if (select count(*) from public.team_members where user_id = v_user) >= 10 then
    raise exception 'too_many_memberships';
  end if;
  insert into public.team_members (team_id, user_id) values (v_team, v_user);
  return v_team;
end;
$$;

create function public.leave_team(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.teams where id = p_team_id and captain_id = (select auth.uid())
  ) then
    raise exception 'captain_cannot_leave';
  end if;
  delete from public.team_members where team_id = p_team_id and user_id = (select auth.uid());
end;
$$;

-- El capitán saca a un miembro por su identificador público: el id de cuenta no sale de la base
create function public.remove_team_member(p_team_id uuid, p_public_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member uuid;
begin
  perform public.team_assert_captain(p_team_id);
  select user_id into v_member from public.profiles where public_id = p_public_id;
  if v_member is null or v_member = (select auth.uid()) then
    raise exception 'invalid_member';
  end if;
  delete from public.team_members where team_id = p_team_id and user_id = v_member;
end;
$$;

create function public.transfer_team_captain(p_team_id uuid, p_public_id text)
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
  update public.teams set captain_id = v_member where id = p_team_id;
end;
$$;

create function public.delete_team(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.team_assert_captain(p_team_id);
  delete from public.teams where id = p_team_id;
end;
$$;

-- Plantilla pública: lo mismo que enseña cada perfil, más quién es el capitán
create function public.team_roster(p_team_id uuid)
returns table (
  public_id text,
  display_name text,
  avatar_url text,
  is_captain boolean,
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
    t.captain_id = m.user_id,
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
    m.joined_at
  order by t.captain_id = m.user_id desc, m.joined_at;
$$;

-- Los equipos del jugador que ha entrado, con su papel en cada uno
create function public.my_teams()
returns table (
  id uuid,
  name text,
  tag text,
  logo_file text,
  is_captain boolean,
  members integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.name, t.tag, t.logo_file, t.captain_id = (select auth.uid()),
    (select count(*)::integer from public.team_members c where c.team_id = t.id)
  from public.team_members m
  join public.teams t on t.id = m.team_id
  where m.user_id = (select auth.uid())
  order by t.name;
$$;

-- Los equipos en los que juega un perfil público
create function public.player_teams(p_public_id text)
returns table (id uuid, name text, tag text, logo_file text, is_captain boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.name, t.tag, t.logo_file, t.captain_id = p.user_id
  from public.profiles p
  join public.team_members m on m.user_id = p.user_id
  join public.teams t on t.id = m.team_id
  where p.public_id = p_public_id
  order by t.name;
$$;

revoke all on function public.create_team(text, text) from public;
revoke all on function public.update_team(uuid, text, text) from public;
revoke all on function public.set_team_logo(uuid, text) from public;
revoke all on function public.team_invite_token(uuid) from public;
revoke all on function public.regenerate_team_invite(uuid) from public;
revoke all on function public.team_invite_preview(text) from public;
revoke all on function public.join_team(text) from public;
revoke all on function public.leave_team(uuid) from public;
revoke all on function public.remove_team_member(uuid, text) from public;
revoke all on function public.transfer_team_captain(uuid, text) from public;
revoke all on function public.delete_team(uuid) from public;
revoke all on function public.team_roster(uuid) from public;
revoke all on function public.my_teams() from public;
revoke all on function public.player_teams(text) from public;

grant execute on function public.create_team(text, text) to authenticated;
grant execute on function public.update_team(uuid, text, text) to authenticated;
grant execute on function public.set_team_logo(uuid, text) to authenticated;
grant execute on function public.team_invite_token(uuid) to authenticated;
grant execute on function public.regenerate_team_invite(uuid) to authenticated;
grant execute on function public.team_invite_preview(text) to anon, authenticated;
grant execute on function public.join_team(text) to authenticated;
grant execute on function public.leave_team(uuid) to authenticated;
grant execute on function public.remove_team_member(uuid, text) to authenticated;
grant execute on function public.transfer_team_captain(uuid, text) to authenticated;
grant execute on function public.delete_team(uuid) to authenticated;
grant execute on function public.team_roster(uuid) to anon, authenticated;
grant execute on function public.my_teams() to authenticated;
grant execute on function public.player_teams(text) to anon, authenticated;

-- Logos de los equipos: mismo esquema que los del Pick'em (bucket privado, servido por la web)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-logos', 'team-logos', false, 524288, array['image/png'])
on conflict (id) do nothing;
