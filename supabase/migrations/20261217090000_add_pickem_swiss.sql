-- Fase suiza: los equipos juegan rondas emparejados por balance hasta llegar a N victorias
-- (pasan) o N derrotas (fuera). Sus series son series normales con side = 'swiss': se predicen
-- y puntúan igual que las del cuadro, sin winner_to ni loser_to porque el cruce siguiente se
-- genera al acabar cada ronda. Es aditiva: nada de lo que existe cambia.

alter table public.pickem_stages drop constraint pickem_stages_kind_check;
alter table public.pickem_stages
  add constraint pickem_stages_kind_check check (kind in ('groups', 'bracket', 'swiss'));

alter table public.pickem_stages
  add column swiss_wins integer check (swiss_wins between 1 and 5),
  add column swiss_losses integer check (swiss_losses between 1 and 5),
  add constraint pickem_stages_swiss_rules_check
    check ((kind = 'swiss') = (swiss_wins is not null and swiss_losses is not null));

alter table public.pickem_series drop constraint pickem_series_side_check;
alter table public.pickem_series
  add constraint pickem_series_side_check check (side in ('upper', 'lower', 'final', 'swiss'));
