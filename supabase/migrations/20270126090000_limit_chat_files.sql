-- Máximo de 10 archivos por equipo y partido en el chat (los del staff no cuentan) y capturas en WebP,
-- que pesan bastante menos. Hay que aplicarla antes de publicar la web que la usa.

update storage.buckets
set allowed_mime_types =
  array['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream']
where id = 'tournament-evidence';

-- Lo que impide escribir en el chat, o la inscripción con la que se escribe. La web la llama también
-- antes de guardar el archivo, para no subir lo que después se va a rechazar.
create function public.check_match_message(p_match_id uuid, p_with_file boolean)
returns uuid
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
  if p_with_file then
    -- De uno en uno por equipo: si no, dos envíos a la vez verían el mismo hueco libre
    perform pg_advisory_xact_lock(hashtextextended(p_match_id::text || v_entry::text, 0));
    -- El mismo máximo que CHAT_FILES_MAX en la web. Los ocultos cuentan: siguen guardados
    if (
      select count(*) from public.tournament_messages
      where match_id = p_match_id and entry_id = v_entry and file_name is not null
    ) >= 10 then
      raise exception 'file_limit';
    end if;
  end if;
  return v_entry;
end;
$$;

create or replace function public.send_match_message(
  p_match_id uuid, p_body text, p_file text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_entry uuid := public.check_match_message(p_match_id, p_file is not null);
begin
  -- Se puede llamar sin pasar por la web: que nadie apunte al fichero de otro partido
  if p_file is not null
    and p_file !~ ('^' || p_match_id::text || '-chat-[0-9a-f-]{36}\.(jpg|png|webp|replay)$') then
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

revoke all on function public.check_match_message(uuid, boolean) from public, anon;
grant execute on function public.check_match_message(uuid, boolean) to authenticated;
