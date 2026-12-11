-- Lo que ya han hecho las tareas programadas del Pick'em (avisos de Discord, actualizaciones de la
-- IA), para no repetirlo: cada fila se inserta una sola vez y la clave primaria impide duplicados.
create table public.pickem_automation_log (
  event_id uuid not null references public.pickem_events (id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 32),
  ref text not null check (char_length(ref) between 1 and 2000),
  created_at timestamptz not null default now(),
  primary key (event_id, kind, ref)
);

-- Sin políticas: solo el servidor (service role) lee y escribe
alter table public.pickem_automation_log enable row level security;
