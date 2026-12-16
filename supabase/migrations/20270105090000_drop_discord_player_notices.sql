-- Los avisos a jugadores salen solo en la campana de la web: Discord ya no menciona a nadie.
-- Se borra el registro de avisos enviados y las funciones que leían el id de Discord para
-- mencionar. El login con Discord sigue igual. Los avisos al staff (DISCORD_STAFF_WEBHOOK_URL)
-- no usan nada de esto.

drop table public.tournament_player_notices;
drop function public.tournament_discord_ids(uuid);
drop function public.player_discord_id(uuid);

-- La verificación de rangos también avisa en la campana
alter table public.player_notifications drop constraint player_notifications_kind_check;
alter table public.player_notifications add constraint player_notifications_kind_check
  check (kind in (
    'check_in_open', 'match_ready', 'result_reported', 'call_taken',
    'rank_verified', 'rank_rejected'
  ));
