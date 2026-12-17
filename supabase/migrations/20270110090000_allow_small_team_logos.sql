-- Junto a cada logo se guarda una copia pequeña (96 px) para listas y cuadros: WebP, o PNG en
-- los navegadores que no saben generar WebP
update storage.buckets
set allowed_mime_types = array['image/png', 'image/webp']
where id in ('pickem-logos', 'team-logos');
