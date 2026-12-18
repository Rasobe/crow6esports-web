-- Lo que ya se ha anunciado en el canal público de Discord (inscripciones abiertas, podios y
-- noticias), para no repetirlo: la clave primaria impide anunciar dos veces lo mismo.
create table public.public_announcement_log (
  key text primary key check (char_length(key) between 1 and 300),
  created_at timestamptz not null default now()
);

-- Sin políticas: solo el servidor (service role) lee y escribe
alter table public.public_announcement_log enable row level security;
