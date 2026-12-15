-- Como prueba del resultado vale también la repetición (.replay) de Rocket League
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'application/octet-stream']
where id = 'tournament-evidence';
