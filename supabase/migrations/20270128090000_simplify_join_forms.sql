-- Formularios de entrada por pasos: el de jugador deja de pedir horas jugadas, reacción a las
-- derrotas, coaching y experiencia (sí o no), y pregunta si ahora está en un equipo. Las
-- solicitudes anteriores conservan sus respuestas.
alter table public.tryout_requests
  alter column hours_played drop not null,
  alter column reaction_to_losses drop not null,
  alter column open_to_coaching drop not null,
  alter column has_competitive_exp drop not null,
  add column team_status text check (team_status in ('never', 'free', 'current'));

-- Casters y realización, como un rol más del staff
alter table public.join_requests drop constraint join_requests_staff_role_check;
alter table public.join_requests add constraint join_requests_staff_role_check check (
  staff_role in (
    'coach', 'analyst', 'caster', 'tournaments', 'moderation', 'design', 'video', 'social', 'other'
  )
);
