-- Aceptación de las bases de la web, aparte de la de las predicciones. Las cuentas anteriores se
-- quedan en null: la web se lo pregunta a cada una al entrar. No se toca nada de lo guardado.
alter table public.pickem_profiles add column accepted_site_terms_at timestamptz;

grant insert (accepted_site_terms_at), update (accepted_site_terms_at) on public.pickem_profiles
  to authenticated;
