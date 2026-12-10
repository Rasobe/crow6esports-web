-- Pick'em: los logos de los equipos, subidos desde el panel (PNG de 256x256).
-- El bucket es privado: solo el servidor, con la clave de servicio, escribe y lee en él, y la
-- web los sirve desde /api/pickem/logos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pickem-logos', 'pickem-logos', false, 524288, array['image/png'])
on conflict (id) do nothing;
