-- Una cuenta de Rocket League solo puede estar verificada en un perfil. Cualquiera puede escribir
-- el enlace de otro (si se bloqueara al guardar, bastaría con poner el de un jugador para quitarle
-- el sitio), así que la regla se aplica al verificar: el staff ve quién más usa ese Tracker y la
-- base de datos rechaza una segunda verificación.

-- La cuenta, sin el dominio: rocketleague.tracker.network y tracker.gg son la misma. El enlace ya
-- se guarda en su forma canónica, así que basta con quitar el principio y pasarlo a minúsculas.
alter table public.profiles
  add column tracker_key text generated always as (
    lower(regexp_replace(tracker_url, '^https://[^/]+/rocket-league/profile/', ''))
  ) stored;

create index profiles_tracker_key_idx on public.profiles (tracker_key)
  where tracker_key is not null;

-- La cuenta con la que se verificó. Solo tiene valor mientras la revisión está verificada.
alter table public.rank_reviews add column tracker_key text;

create function public.rank_review_tracker_key()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.tracker_key := case
    when new.status = 'verified' then
      (select tracker_key from public.profiles where user_id = new.user_id)
  end;
  return new;
end;
$$;

revoke all on function public.rank_review_tracker_key() from public, anon, authenticated;

create trigger rank_review_tracker_key
  before insert or update on public.rank_reviews
  for each row
  execute function public.rank_review_tracker_key();

-- Las verificaciones de antes. Si una cuenta ya estaba verificada en dos perfiles, se queda la
-- más antigua y las demás vuelven a pendientes para que el staff decida.
update public.rank_reviews rv
set tracker_key = p.tracker_key
from public.profiles p
where p.user_id = rv.user_id and rv.status = 'verified';

with ranked as (
  select user_id,
    row_number() over (partition by tracker_key order by reviewed_at nulls last, user_id) as n
  from public.rank_reviews
  where status = 'verified' and tracker_key is not null
)
update public.rank_reviews rv
set status = 'pending', submitted_at = now(), reviewed_at = null, reviewed_by = null,
  reason = null, reminded_at = null
from ranked
where ranked.user_id = rv.user_id and ranked.n > 1;

create unique index rank_reviews_verified_tracker_key
  on public.rank_reviews (tracker_key)
  where status = 'verified' and tracker_key is not null;
