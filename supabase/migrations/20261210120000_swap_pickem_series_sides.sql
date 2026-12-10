-- Pick'em: invertir el orden de los dos equipos de una serie pendiente, desde el panel.
-- Todo va en una transacción: los equipos, el hueco al que apuntan las series anteriores y el
-- marcador de las predicciones (de usuarios y de la IA), que está orientado a A y B.

create function public.pickem_swap_series_sides(p_series_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pickem_series
    set team_a_id = team_b_id, team_b_id = team_a_id
    where id = p_series_id and status = 'pending';
  if not found then
    raise exception 'The series % is not pending', p_series_id;
  end if;

  update public.pickem_series
    set next_winner_slot = case next_winner_slot when 'a' then 'b' else 'a' end
    where next_winner_series_id = p_series_id;
  update public.pickem_series
    set next_loser_slot = case next_loser_slot when 'a' then 'b' else 'a' end
    where next_loser_series_id = p_series_id;

  update public.pickem_predictions
    set score_a = score_b, score_b = score_a
    where series_id = p_series_id;
  update public.pickem_ai_predictions
    set score_a = score_b, score_b = score_a
    where series_id = p_series_id;
end;
$$;

-- Solo el servidor (clave de servicio) puede llamarla.
revoke all on function public.pickem_swap_series_sides(uuid) from public, anon, authenticated;
grant execute on function public.pickem_swap_series_sides(uuid) to service_role;
