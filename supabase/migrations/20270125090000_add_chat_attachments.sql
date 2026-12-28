-- Pruebas en el chat del partido: una captura o una repetición por mensaje. El fichero lo sube la web
-- al bucket privado `tournament-evidence`, con el id del partido delante, y se borra con los demás.

alter table public.tournament_messages
  add column file_name text,
  drop constraint tournament_messages_body_check,
  add constraint tournament_messages_body_check check (
    char_length(body) <= 500 and (char_length(body) > 0 or file_name is not null)
  );

create unique index tournament_messages_file_idx on public.tournament_messages (file_name)
where file_name is not null;

-- Cambia lo que devuelven o lo que reciben: hay que borrarlas antes de crearlas otra vez
drop function public.my_match_messages(uuid, bigint);
drop function public.tournament_chat_messages(uuid, bigint);
drop function public.send_match_message(uuid, text);

create function public.tournament_chat_messages(p_match_id uuid, p_after bigint)
returns table (
  id bigint, side text, author_name text, body text, created_at timestamptz, user_id uuid,
  is_hidden boolean, is_muted boolean, file_name text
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
      ),
      c.file_name
    from public.tournament_messages c
    join public.tournament_matches m on m.id = c.match_id
    where c.match_id = p_match_id and (c.id > p_after or c.hidden_at is not null)
    order by c.id desc
    limit 200
  ) latest
  order by 1;
$$;

-- De un mensaje oculto, los jugadores no reciben ni el texto ni el fichero
create function public.my_match_messages(p_match_id uuid, p_after bigint)
returns table (
  id bigint, side text, author_name text, body text, created_at timestamptz, is_mine boolean,
  is_hidden boolean, file_name text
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
      c.is_hidden,
      case when c.is_hidden then null else c.file_name end
    from public.tournament_chat_messages(p_match_id, p_after) c;
end;
$$;

create function public.send_match_message(p_match_id uuid, p_body text, p_file text default null)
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
  -- Se puede llamar sin pasar por la web: que nadie apunte al fichero de otro partido
  if p_file is not null
    and p_file !~ ('^' || p_match_id::text || '-chat-[0-9a-f-]{36}\.(jpg|png|replay)$') then
    raise exception 'invalid_file';
  end if;
  insert into public.tournament_messages (match_id, entry_id, user_id, author_name, body, file_name)
  select p_match_id, v_entry, v_user,
    coalesce(
      (select display_name from public.profiles where user_id = v_user),
      (select name from public.tournament_entries where id = v_entry)
    ),
    btrim(p_body), p_file;
end;
$$;

-- Si quien llama puede abrir ese fichero: juega el partido y el mensaje no está oculto
create function public.can_read_chat_file(p_file text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tournament_messages c
    where c.file_name = p_file and c.hidden_at is null
      and public.tournament_chat_entry(c.match_id) is not null
  );
$$;

revoke all on function public.tournament_chat_messages(uuid, bigint)
  from public, anon, authenticated;
revoke all on function public.my_match_messages(uuid, bigint) from public, anon;
revoke all on function public.send_match_message(uuid, text, text) from public, anon;
revoke all on function public.can_read_chat_file(text) from public, anon;
grant execute on function public.tournament_chat_messages(uuid, bigint) to service_role;
grant execute on function public.my_match_messages(uuid, bigint) to authenticated;
grant execute on function public.send_match_message(uuid, text, text) to authenticated;
grant execute on function public.can_read_chat_file(text) to authenticated;
