-- Vías para entrar en el club: jugador (los tryouts de siempre), staff, creador de contenido y
-- nuevo juego. Cada una se abre y se cierra desde el panel, con una fecha de cierre opcional y un
-- texto corto de qué se busca ahora en cada idioma.
create table public.recruitment_paths (
  path text primary key check (path in ('player', 'staff', 'creator', 'game')),
  is_open boolean not null default false,
  -- Último día abierto (hora de España); pasado ese día, la vía se ve cerrada aunque siga marcada
  closes_on date,
  summary_es text check (char_length(summary_es) <= 300),
  summary_en text check (char_length(summary_en) <= 300),
  updated_at timestamptz not null default now()
);

-- Los tryouts empiezan cerrados, como hasta ahora sin TRYOUTS_OPEN; las vías nuevas, abiertas
insert into public.recruitment_paths (path, is_open) values
  ('player', false),
  ('staff', true),
  ('creator', true),
  ('game', true);

-- Cualquiera puede leer el estado; solo el servidor (service role) lo cambia
alter table public.recruitment_paths enable row level security;
revoke all on public.recruitment_paths from anon, authenticated;
grant select on public.recruitment_paths to anon, authenticated;
create policy "recruitment_paths_public_read"
  on public.recruitment_paths for select to anon, authenticated using (true);

-- Solicitudes de staff, creadores y nuevo juego. Las de jugador siguen en tryout_requests.
create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  status text not null default 'new'
    check (status in ('new', 'contacted', 'accepted', 'rejected')),
  locale text not null check (locale in ('es', 'en')),
  path text not null check (path in ('staff', 'creator', 'game')),

  discord text not null check (discord ~* '^[a-z0-9_.]{2,32}$'),
  birth_date date not null,
  country text not null check (char_length(country) between 1 and 200),
  staff_role text check (
    staff_role in ('coach', 'analyst', 'tournaments', 'moderation', 'design', 'video', 'social', 'other')
  ),
  platforms text[] check (
    platforms <@ array['twitch', 'youtube', 'tiktok', 'kick', 'instagram', 'x', 'other']
  ),
  game text check (char_length(game) between 1 and 200),
  game_roster text check (game_roster in ('solo', 'team')),
  links text check (char_length(links) <= 500),
  availability text check (char_length(availability) <= 200),
  experience text not null check (char_length(experience) between 10 and 2000),
  motivation text not null check (char_length(motivation) between 10 and 2000),

  notes text check (char_length(notes) <= 4000),
  source_page text check (char_length(source_page) <= 200),
  referrer text check (char_length(referrer) <= 500),
  utm_source text check (char_length(utm_source) <= 100),
  utm_medium text check (char_length(utm_medium) <= 100),
  utm_campaign text check (char_length(utm_campaign) <= 100),

  -- Cada vía exige sus propios datos
  check (
    case path
      when 'staff' then staff_role is not null
      when 'creator' then cardinality(platforms) > 0 and links is not null
      when 'game' then game is not null and game_roster is not null
    end
  )
);

create index join_requests_status_created_at_idx
  on public.join_requests (status, created_at desc);
create index join_requests_path_created_at_idx on public.join_requests (path, created_at desc);

-- Sin políticas: solo el servidor (service role) lee y escribe
alter table public.join_requests enable row level security;
revoke all on public.join_requests from anon, authenticated;
