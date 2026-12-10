-- Pick'em: los puntos los calcula Postgres a partir del resultado de cada serie.
-- Antes solo se puntuaba al guardar el resultado desde /admin/pickem: si una serie se cerraba por
-- otra vía (editor de Supabase, SQL) o se regeneraba la predicción, los puntos se quedaban a null
-- y el ranking mostraba 0 para todos. Ahora un trigger puntúa cada vez que cambia una serie o una
-- predicción, y al final se recalculan todas las series ya jugadas.
-- Reglas: 1 punto por acertar el ganador, +2 por el marcador exacto; la final vale el doble.

create function public.pickem_pick_points(
  p_winner_id uuid,
  p_score_a integer,
  p_score_b integer,
  p_series_id uuid
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when s.status <> 'finished' or s.winner_id is null then null
    when p_winner_id <> s.winner_id then 0
    else (1 + case when p_score_a = s.score_a and p_score_b = s.score_b then 2 else 0 end)
      * case when s.side = 'final' then 2 else 1 end
  end
  from public.pickem_series s
  where s.id = p_series_id;
$$;

revoke all on function public.pickem_pick_points(uuid, integer, integer, uuid) from public;

-- Al crear o cambiar una predicción (de un usuario o de la IA), sus puntos salen de la serie.
create function public.pickem_set_pick_points()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.points := public.pickem_pick_points(new.winner_id, new.score_a, new.score_b, new.series_id);
  return new;
end;
$$;

create trigger pickem_predictions_points
  before insert or update on public.pickem_predictions
  for each row execute function public.pickem_set_pick_points();

create trigger pickem_ai_predictions_points
  before insert or update on public.pickem_ai_predictions
  for each row execute function public.pickem_set_pick_points();

-- Al cerrar o corregir una serie, se vuelven a puntuar todas sus predicciones.
create function public.pickem_rescore_series()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pickem_predictions set points = null where series_id = new.id;
  update public.pickem_ai_predictions set points = null where series_id = new.id;
  return null;
end;
$$;

create trigger pickem_series_rescore
  after update of status, winner_id, score_a, score_b, side on public.pickem_series
  for each row execute function public.pickem_rescore_series();

revoke all on function public.pickem_set_pick_points() from public;
revoke all on function public.pickem_rescore_series() from public;

-- Recalcula lo que ya está jugado (el update dispara el trigger de cada predicción).
update public.pickem_predictions set points = null;
update public.pickem_ai_predictions set points = null;
