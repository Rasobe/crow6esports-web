-- Moderación del chat de los partidos: los jugadores reportan mensajes del rival y el staff los
-- oculta o silencia a su autor durante el torneo. Todo lo que hace el staff va al registro de
-- decisiones desde la web.

alter table public.tournament_messages
  add column hidden_at timestamptz,
  add column hidden_by text;

-- Silenciado en un torneo: puede leer el chat, pero no escribir
create table public.tournament_chat_mutes (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  muted_at timestamptz not null default now(),
  muted_by text not null,
  reason text check (reason is null or char_length(reason) <= 200),
  primary key (tournament_id, user_id)
);

alter table public.tournament_chat_mutes enable row level security;
revoke all on public.tournament_chat_mutes from anon, authenticated;

-- Un reporte por jugador y mensaje. Se borran con el mensaje
create table public.tournament_message_reports (
  message_id bigint not null references public.tournament_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by text,
  primary key (message_id, user_id)
);

create index tournament_message_reports_open_idx
  on public.tournament_message_reports (message_id) where resolved_at is null;
create index tournament_message_reports_user_idx
  on public.tournament_message_reports (user_id, created_at);

alter table public.tournament_message_reports enable row level security;
revoke all on public.tournament_message_reports from anon, authenticated;

-- Cambia lo que devuelven: hay que borrarlas antes de crearlas otra vez
drop function public.my_match_messages(uuid, bigint);
drop function public.tournament_chat_messages(uuid, bigint);

-- Los últimos 200 posteriores a `p_after` y, además, los ocultos: así quien ya los tenía en
-- pantalla los cambia sin recargar
create function public.tournament_chat_messages(p_match_id uuid, p_after bigint)
returns table (
  id bigint, side text, author_name text, body text, created_at timestamptz, user_id uuid,
  is_hidden boolean, is_muted boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select * from (
    select c.id,
      case when c.entry_id is null then 'admin' when c.entry_id = m.entry_a_id then 'a' else 'b' end,
      c.author_name, c.body, c.created_at, c.user_id,
      c.hidden_at is not null,
      exists (
        select 1 from public.tournament_chat_mutes mu
        where mu.tournament_id = m.tournament_id and mu.user_id = c.user_id
      )
    from public.tournament_messages c
    join public.tournament_matches m on m.id = c.match_id
    where c.match_id = p_match_id and (c.id > p_after or c.hidden_at is not null)
    order by c.id desc
    limit 200
  ) latest
  order by 1;
$$;

-- Los jugadores no ven el texto oculto ni quién está silenciado
create function public.my_match_messages(p_match_id uuid, p_after bigint)
returns table (
  id bigint, side text, author_name text, body text, created_at timestamptz, is_mine boolean,
  is_hidden boolean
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
    select c.id, c.side, c.author_name,
      case when c.is_hidden then '' else c.body end,
      c.created_at,
      coalesce(c.user_id = (select auth.uid()), false),
      c.is_hidden
    from public.tournament_chat_messages(p_match_id, p_after) c;
end;
$$;

create or replace function public.send_match_message(p_match_id uuid, p_body text)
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
  if exists (
    select 1 from public.tournament_chat_mutes mu
    join public.tournament_matches m on m.tournament_id = mu.tournament_id
    where m.id = p_match_id and mu.user_id = v_user
  ) then
    raise exception 'muted';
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

-- Solo mensajes del rival. `is_first`: nadie lo tenía reportado aún, se avisa al staff una vez
create function public.report_match_message(p_message_id bigint)
returns table (
  is_first boolean, tournament_name text, tournament_slug text, match_id uuid,
  author_name text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_message record;
  v_entry uuid;
  v_inserted integer;
begin
  select c.match_id, c.entry_id, c.author_name, c.hidden_at, t.name, t.slug
  into v_message
  from public.tournament_messages c
  join public.tournament_matches m on m.id = c.match_id
  join public.tournaments t on t.id = m.tournament_id
  where c.id = p_message_id;
  if not found then
    raise exception 'not_in_match';
  end if;
  v_entry := public.tournament_chat_entry(v_message.match_id);
  if v_entry is null then
    raise exception 'not_in_match';
  end if;
  if v_message.entry_id is null or v_message.entry_id = v_entry then
    raise exception 'not_reportable';
  end if;
  if (
    select count(*) from public.tournament_message_reports
    where user_id = v_user and created_at > now() - interval '10 minutes'
  ) >= 10 then
    raise exception 'too_fast';
  end if;

  insert into public.tournament_message_reports (message_id, user_id)
  values (p_message_id, v_user)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;

  return query select
    v_inserted > 0 and v_message.hidden_at is null and not exists (
      select 1 from public.tournament_message_reports r
      where r.message_id = p_message_id and r.user_id <> v_user and r.resolved_at is null
    ),
    v_message.name, v_message.slug, v_message.match_id, v_message.author_name;
end;
$$;

-- Para el panel: los mensajes con reportes sin resolver, el más antiguo primero
create function public.tournament_open_chat_reports(p_tournament_id uuid)
returns table (
  message_id bigint, match_id uuid, author_name text, body text, sent_at timestamptz,
  is_hidden boolean, is_muted boolean, report_count integer, first_reported_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.match_id, c.author_name, c.body, c.created_at,
    c.hidden_at is not null,
    exists (
      select 1 from public.tournament_chat_mutes mu
      where mu.tournament_id = m.tournament_id and mu.user_id = c.user_id
    ),
    count(*)::integer, min(r.created_at)
  from public.tournament_message_reports r
  join public.tournament_messages c on c.id = r.message_id
  join public.tournament_matches m on m.id = c.match_id
  where m.tournament_id = p_tournament_id and r.resolved_at is null
  group by c.id, m.tournament_id
  order by min(r.created_at);
$$;

-- Con el nombre de su perfil o, si no tiene, el último con el que escribió en el torneo
create function public.tournament_muted_players(p_tournament_id uuid)
returns table (user_id uuid, name text, muted_at timestamptz, muted_by text, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select mu.user_id,
    coalesce(
      (select p.display_name from public.profiles p where p.user_id = mu.user_id),
      (
        select c.author_name from public.tournament_messages c
        join public.tournament_matches m on m.id = c.match_id
        where m.tournament_id = mu.tournament_id and c.user_id = mu.user_id
        order by c.id desc limit 1
      ),
      '?'
    ),
    mu.muted_at, mu.muted_by, mu.reason
  from public.tournament_chat_mutes mu
  where mu.tournament_id = p_tournament_id
  order by mu.muted_at;
$$;

revoke all on function public.tournament_chat_messages(uuid, bigint)
  from public, anon, authenticated;
revoke all on function public.my_match_messages(uuid, bigint) from public, anon;
revoke all on function public.report_match_message(bigint) from public, anon;
revoke all on function public.tournament_open_chat_reports(uuid) from public, anon, authenticated;
revoke all on function public.tournament_muted_players(uuid) from public, anon, authenticated;
grant execute on function public.tournament_chat_messages(uuid, bigint) to service_role;
grant execute on function public.my_match_messages(uuid, bigint) to authenticated;
grant execute on function public.report_match_message(bigint) to authenticated;
grant execute on function public.tournament_open_chat_reports(uuid) to service_role;
grant execute on function public.tournament_muted_players(uuid) to service_role;
