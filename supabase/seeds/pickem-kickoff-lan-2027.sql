-- Datos de prueba del Pick'em: RLCS 2027 Kick-Off LAN con 24 equipos ficticios.
-- Las fechas y los equipos son inventados: se sustituyen por los reales desde /admin/pickem
-- cuando se anuncien. El cuadro (doble eliminación, seeds 1-8 con bye) se genera desde el panel
-- con "Generar cuadro", así su lógica vive en un único sitio y está probada.
-- Ejecutar en el SQL Editor de Supabase. Se puede repetir: no duplica nada.

insert into public.pickem_events (slug, name, starts_on, ends_on, format, status, season)
values ('rlcs-kickoff-lan-2027', 'RLCS 2027 Kick-Off LAN', '2027-03-04', '2027-03-07', 'double_elim', 'draft', 2027)
on conflict (slug) do nothing;

insert into public.pickem_teams (event_id, name, region, seed, players)
select
  e.id,
  format('Team %s', lpad(n::text, 2, '0')),
  (array['EU', 'NA', 'SAM', 'MENA', 'OCE', 'APAC', 'SSA'])[1 + (n - 1) % 7],
  n,
  jsonb_build_array(
    format('T%s Player 1', lpad(n::text, 2, '0')),
    format('T%s Player 2', lpad(n::text, 2, '0')),
    format('T%s Player 3', lpad(n::text, 2, '0'))
  )
from public.pickem_events e
cross join generate_series(1, 24) as n
where e.slug = 'rlcs-kickoff-lan-2027'
on conflict (event_id, seed) do nothing;
