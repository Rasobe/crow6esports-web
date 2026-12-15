-- Enlaces a las repeticiones (ballchasing.com) que comparte cada equipo de un partido jugado.
-- Se leen y escriben solo desde el servidor, que comprueba antes quién es y en qué equipo juega.
create table public.tournament_match_replays (
  match_id uuid not null references public.tournament_matches (id) on delete cascade,
  slot text not null check (slot in ('a', 'b')),
  url text not null check (url ~ '^https://ballchasing\.com/(replay|group)/[A-Za-z0-9-]{4,80}$'),
  added_at timestamptz not null default now(),
  primary key (match_id, slot)
);

alter table public.tournament_match_replays enable row level security;
revoke all on public.tournament_match_replays from anon, authenticated;

-- Si el partido cambia de equipos (un admin corrige el cuadro), sus repeticiones ya no valen
create or replace function public.tournament_match_replays_reset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.entry_a_id is distinct from old.entry_a_id
    or new.entry_b_id is distinct from old.entry_b_id then
    delete from public.tournament_match_replays where match_id = new.id;
  end if;
  return new;
end;
$$;

create trigger tournament_match_replays_reset
after update of entry_a_id, entry_b_id on public.tournament_matches
for each row execute function public.tournament_match_replays_reset();
