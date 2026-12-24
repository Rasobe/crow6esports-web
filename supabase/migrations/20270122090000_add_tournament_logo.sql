-- Logo de cada torneo y, opcional, su patrocinador principal. La licencia de Psyonix solo deja
-- enseñar la marca dentro del logo del torneo: `sponsored_logo_file` es esa imagen ya compuesta, y
-- la única que ve el público. Los otros dos ficheros sirven para volver a componerla.
-- Los torneos que ya existen se quedan sin logo y no cambian.

alter table public.tournaments
  add column logo_file text,
  add column sponsor_name text check (char_length(sponsor_name) between 1 and 60),
  add column sponsor_logo_file text,
  add column sponsored_logo_file text,
  add constraint tournaments_sponsor_complete check (
    num_nulls(sponsor_name, sponsor_logo_file, sponsored_logo_file) in (0, 3)
    and (sponsor_name is null or logo_file is not null)
  );

-- Privado: solo el servidor, con la clave de servicio, escribe y lee
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tournament-logos', 'tournament-logos', false, 1048576, array['image/png'])
on conflict (id) do nothing;
