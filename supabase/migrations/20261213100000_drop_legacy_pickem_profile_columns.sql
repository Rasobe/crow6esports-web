-- Limpieza tras pasar a la cuenta global: el nombre y el avatar viven en public.profiles y
-- ya no hay ninguna versión desplegada que los escriba en pickem_profiles.
-- Ejecutar solo con la versión que lee los nombres de public.profiles ya en producción.
drop trigger pickem_profiles_sync_profile on public.pickem_profiles;
drop function public.sync_profile_from_pickem();

alter table public.pickem_profiles
  drop column discord_name,
  drop column avatar_url;
