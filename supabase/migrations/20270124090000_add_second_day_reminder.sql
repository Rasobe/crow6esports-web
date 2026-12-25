-- Aviso a los equipos que siguen vivos antes del segundo día de un torneo: en la campana de la web
-- y por correo a quien tiene activados los recordatorios. Hay que aplicarla antes de publicar el
-- código que lo manda: sin ella, la base de datos rechaza el aviso y los que van con él.

alter table public.player_notifications drop constraint player_notifications_kind_check;
alter table public.player_notifications add constraint player_notifications_kind_check
  check (kind in (
    'check_in_open', 'match_ready', 'second_day', 'result_reported', 'call_taken',
    'rank_verified', 'rank_rejected', 'announcement', 'tournament_ban'
  ));

alter table public.tournament_reminder_log drop constraint tournament_reminder_log_kind_check;
alter table public.tournament_reminder_log add constraint tournament_reminder_log_kind_check
  check (kind in ('day_before', 'check_in_open', 'second_day'));
