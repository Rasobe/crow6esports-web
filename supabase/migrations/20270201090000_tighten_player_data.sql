-- Supabase da todos los permisos por defecto a anon y authenticated en cada tabla nueva. Las reglas
-- RLS ya impiden tocar filas de otros; esto limita además qué puede escribir cada jugador en la
-- suya: ni la fecha en que se unió ni su identificador público se cambian desde fuera.
revoke all on public.profiles, public.profile_ranks, public.teams, public.team_members,
  public.team_invites, public.public_announcement_log, public.pickem_automation_log
  from anon, authenticated;

-- Los equipos y sus plantillas son públicos; se cambian solo con las funciones
grant select on public.teams, public.team_members to anon, authenticated;
grant select on public.profiles, public.profile_ranks to authenticated;
-- user_id va también en update porque el upsert lo vuelve a escribir; RLS solo admite el propio
grant insert (user_id, display_name, avatar_url, updated_at) on public.profiles to authenticated;
grant update (user_id, display_name, avatar_url, tracker_url, reminder_locale, featured_badge,
  updated_at) on public.profiles to authenticated;
grant insert (user_id, playlist, rank, mmr, updated_at),
  update (user_id, playlist, rank, mmr, updated_at), delete
  on public.profile_ranks to authenticated;

-- Quitar los peaks borra su verificación, aunque quede puesto el enlace de RL Tracker
create or replace function public.rank_review_reset(p_user_id uuid)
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

delete from public.rank_reviews r
where not exists (select 1 from public.profile_ranks p where p.user_id = r.user_id);

-- A los 60 días se vacía también lo que el equipo escribió al llamar al staff
create or replace function public.purge_tournament_private_data(p_tournament_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.tournament_messages
  where match_id in (select id from public.tournament_matches where tournament_id = p_tournament_id);
  delete from public.tournament_chat_mutes where tournament_id = p_tournament_id;
  delete from public.tournament_rooms where tournament_id = p_tournament_id;
  delete from public.player_notifications where tournament_id = p_tournament_id;
  update public.tournament_reports set evidence_file = null
  where tournament_id = p_tournament_id and evidence_file is not null;
  update public.tournament_admin_calls set message = ''
  where tournament_id = p_tournament_id and message <> '';
  delete from public.tournament_game_feeds where tournament_id = p_tournament_id;
  delete from public.tournament_games
  where tournament_id = p_tournament_id and status <> 'confirmed';
  update public.tournament_game_players set account = null
  where game_id in (select id from public.tournament_games where tournament_id = p_tournament_id);
  update public.tournaments set data_purged_at = now() where id = p_tournament_id;
end;
$$;
