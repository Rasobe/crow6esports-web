-- Segundo día de un torneo de doble eliminación, opcional: cuándo empiezan sus cuatro últimas
-- series. Los torneos que ya existen se quedan en un solo día (null) y no cambian.

alter table public.tournaments add column second_day_starts_at timestamptz;
