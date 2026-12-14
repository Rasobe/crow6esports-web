-- Chat de cada partido: lo leen y escriben los dos equipos, con su sesión, y los admins.

create table public.tournament_messages (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.tournament_matches (id) on delete cascade,
  -- Los dos null si escribe un admin
  entry_id uuid references public.tournament_entries (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  author_name text not null,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create index tournament_messages_match_idx on public.tournament_messages (match_id, id);
create index tournament_messages_user_idx on public.tournament_messages (user_id, created_at);

alter table public.tournament_messages enable row level security;
revoke all on public.tournament_messages from anon, authenticated;

-- Igual que antes, y además un rival nuevo no puede leer lo que se habló con el anterior
create or replace function public.tournament_match_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new_teams boolean := new.entry_a_id is distinct from old.entry_a_id
    or new.entry_b_id is distinct from old.entry_b_id;
begin
  if v_new_teams then
    delete from public.tournament_rooms where match_id = new.id;
    delete from public.tournament_messages where match_id = new.id;
  end if;
  if v_new_teams or new.starts_at is distinct from old.starts_at then
    delete from public.tournament_reports where match_id = new.id;
    new.ready_a_at := null;
    new.ready_b_at := null;
  end if;
  return new;
end;
$$;

-- Con qué equipo está en ese partido quien llama; null si no juega ni gestiona ninguno
create function public.tournament_chat_entry(p_match_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.id
  from public.tournament_matches m
  join public.tournaments t on t.id = m.tournament_id
  join public.tournament_entries e on e.id in (m.entry_a_id, m.entry_b_id)
  where m.id = p_match_id and t.status = 'live'
    and m.entry_a_id is not null and m.entry_b_id is not null
    and (
      public.tournament_can_manage_entry(e) or exists (
        select 1 from public.tournament_entry_players p
        where p.entry_id = e.id and p.user_id = (select auth.uid())
      )
    )
  order by e.id = m.entry_a_id desc
  limit 1;
$$;

-- Los últimos 200 posteriores a `p_after`, del más antiguo al más nuevo
create function public.tournament_chat_messages(p_match_id uuid, p_after bigint)
returns table (
  id bigint, side text, author_name text, body text, created_at timestamptz, user_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select * from (
    select c.id,
      case when c.entry_id is null then 'admin' when c.entry_id = m.entry_a_id then 'a' else 'b' end,
      c.author_name, c.body, c.created_at, c.user_id
    from public.tournament_messages c
    join public.tournament_matches m on m.id = c.match_id
    where c.match_id = p_match_id and c.id > p_after
    order by c.id desc
    limit 200
  ) latest
  order by 1;
$$;

create function public.my_match_messages(p_match_id uuid, p_after bigint)
returns table (
  id bigint, side text, author_name text, body text, created_at timestamptz, is_mine boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.tournament_chat_entry(p_match_id) is null then
    raise exception 'not_in_match';
  end if;
  return query
    select c.id, c.side, c.author_name, c.body, c.created_at,
      coalesce(c.user_id = (select auth.uid()), false)
    from public.tournament_chat_messages(p_match_id, p_after) c;
end;
$$;

create function public.send_match_message(p_match_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_entry uuid := public.tournament_chat_entry(p_match_id);
begin
  if v_entry is null then
    raise exception 'not_in_match';
  end if;
  if (
    select count(*) from public.tournament_messages
    where user_id = v_user and created_at > now() - interval '10 seconds'
  ) >= 5 then
    raise exception 'too_fast';
  end if;
  insert into public.tournament_messages (match_id, entry_id, user_id, author_name, body)
  select p_match_id, v_entry, v_user,
    coalesce(
      (select display_name from public.profiles where user_id = v_user),
      (select name from public.tournament_entries where id = v_entry)
    ),
    btrim(p_body);
end;
$$;

revoke all on function public.tournament_chat_entry(uuid) from public, anon, authenticated;
revoke all on function public.tournament_chat_messages(uuid, bigint)
  from public, anon, authenticated;
revoke all on function public.my_match_messages(uuid, bigint) from public, anon;
revoke all on function public.send_match_message(uuid, text) from public, anon;
grant execute on function public.tournament_chat_messages(uuid, bigint) to service_role;
grant execute on function public.my_match_messages(uuid, bigint) to authenticated;
grant execute on function public.send_match_message(uuid, text) to authenticated;
