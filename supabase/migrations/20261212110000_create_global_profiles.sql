-- Cuenta global del jugador: una por persona, compartida por el Pick'em y por lo que venga
-- después. La URL del perfil usa un identificador corto propio; el id de la cuenta no sale
-- nunca de la base de datos. El default se evalúa por fila: cada perfil recibe el suyo.
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  public_id text not null unique
    default substr(md5(gen_random_uuid()::text), 1, 10)
    check (public_id ~ '^[a-z0-9]{6,32}$'),
  display_name text not null check (char_length(display_name) between 1 and 64),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "users read their own global profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "users create their own global profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "users update their own global profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Quien ya jugaba al Pick'em conserva su nombre, avatar y fecha de alta
insert into public.profiles (user_id, display_name, avatar_url, created_at)
select user_id, discord_name, avatar_url, created_at from public.pickem_profiles;

-- El nombre y el avatar viven ahora en la cuenta global. Las columnas antiguas se quedan
-- opcionales para que la versión desplegada siga funcionando hasta el siguiente despliegue;
-- se borrarán en una migración posterior.
alter table public.pickem_profiles alter column discord_name drop not null;

-- Mientras la versión anterior siga escribiendo nombre y avatar en pickem_profiles, se copian a
-- la cuenta global: así nadie que se registre durante el despliegue se queda fuera del ranking.
-- Se borra junto con las columnas antiguas.
create function public.sync_profile_from_pickem()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.discord_name is not null then
    insert into public.profiles (user_id, display_name, avatar_url)
    values (new.user_id, new.discord_name, new.avatar_url)
    on conflict (user_id) do update
      set display_name = excluded.display_name,
        avatar_url = excluded.avatar_url,
        updated_at = now();
  end if;
  return new;
end;
$$;

create trigger pickem_profiles_sync_profile
  after insert or update of discord_name, avatar_url on public.pickem_profiles
  for each row execute function public.sync_profile_from_pickem();

revoke all on function public.sync_profile_from_pickem() from public;

-- Los rankings devuelven ahora el identificador para enlazar cada nombre con su perfil
drop function public.pickem_leaderboard(uuid);
drop function public.pickem_season_leaderboard(integer);

create function public.pickem_leaderboard(p_event_id uuid)
returns table (
  display_name text,
  avatar_url text,
  public_id text,
  is_ai boolean,
  points bigint,
  hits bigint,
  picks bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select ranked.display_name, ranked.avatar_url, ranked.public_id, ranked.is_ai, ranked.points,
    ranked.hits, ranked.picks
  from (
    select pr.display_name, pr.avatar_url, pr.public_id, false as is_ai,
      coalesce(sum(p.points), 0) as points,
      count(*) filter (where p.points > 0) as hits,
      count(*) as picks
    from public.pickem_predictions p
    join public.pickem_series s on s.id = p.series_id
    join public.pickem_profiles pp on pp.user_id = p.user_id
    join public.profiles pr on pr.user_id = p.user_id
    where s.event_id = p_event_id
    group by p.user_id, pr.display_name, pr.avatar_url, pr.public_id

    union all

    select 'IA', null, null, true,
      coalesce(sum(a.points), 0),
      count(*) filter (where a.points > 0),
      count(*)
    from public.pickem_ai_predictions a
    join public.pickem_series s on s.id = a.series_id
    where s.event_id = p_event_id
    having count(*) > 0
  ) ranked
  where public.pickem_event_is_public(p_event_id)
  order by ranked.points desc, ranked.hits desc, ranked.display_name;
$$;

create function public.pickem_season_leaderboard(p_season integer)
returns table (
  display_name text,
  avatar_url text,
  public_id text,
  is_ai boolean,
  points bigint,
  hits bigint,
  picks bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select ranked.display_name, ranked.avatar_url, ranked.public_id, ranked.is_ai, ranked.points,
    ranked.hits, ranked.picks
  from (
    select pr.display_name, pr.avatar_url, pr.public_id, false as is_ai,
      coalesce(sum(p.points), 0) as points,
      count(*) filter (where p.points > 0) as hits,
      count(*) as picks
    from public.pickem_predictions p
    join public.pickem_series s on s.id = p.series_id
    join public.pickem_events e on e.id = s.event_id
    join public.pickem_profiles pp on pp.user_id = p.user_id
    join public.profiles pr on pr.user_id = p.user_id
    where e.season = p_season and e.status <> 'draft'
    group by p.user_id, pr.display_name, pr.avatar_url, pr.public_id

    union all

    select 'IA', null, null, true,
      coalesce(sum(a.points), 0),
      count(*) filter (where a.points > 0),
      count(*)
    from public.pickem_ai_predictions a
    join public.pickem_series s on s.id = a.series_id
    join public.pickem_events e on e.id = s.event_id
    where e.season = p_season and e.status <> 'draft'
    having count(*) > 0
  ) ranked
  order by ranked.points desc, ranked.hits desc, ranked.display_name;
$$;

-- Datos públicos de la cuenta: lo que enseña la cabecera del perfil.
create function public.player_public_profile(p_public_id text)
returns table (display_name text, avatar_url text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select pr.display_name, pr.avatar_url, pr.created_at
  from public.profiles pr
  where pr.public_id = p_public_id;
$$;

-- Un resultado por evento público del Pick'em en el que ha jugado: los totales, nunca las
-- predicciones concretas. El puesto es entre jugadores (sin la IA), con empates compartidos.
create function public.pickem_player_history(p_public_id text)
returns table (
  event_slug text,
  event_name text,
  season integer,
  starts_on date,
  status text,
  points bigint,
  hits bigint,
  decided bigint,
  rank bigint,
  players bigint,
  ai_points bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with totals as (
    select s.event_id, p.user_id,
      coalesce(sum(p.points), 0) as points,
      count(*) filter (where p.points > 0) as hits,
      count(p.points) as decided
    from public.pickem_predictions p
    join public.pickem_series s on s.id = p.series_id
    join public.pickem_events e on e.id = s.event_id
    join public.pickem_profiles pp on pp.user_id = p.user_id
    where e.status <> 'draft'
    group by s.event_id, p.user_id
  ),
  ranked as (
    select totals.*,
      rank() over (partition by event_id order by points desc, hits desc) as rank,
      count(*) over (partition by event_id) as players
    from totals
  ),
  ai as (
    select s.event_id, coalesce(sum(a.points), 0) as points
    from public.pickem_ai_predictions a
    join public.pickem_series s on s.id = a.series_id
    group by s.event_id
  )
  select e.slug, e.name, e.season, e.starts_on, e.status,
    r.points, r.hits, r.decided, r.rank, r.players, ai.points
  from public.profiles pr
  join ranked r on r.user_id = pr.user_id
  join public.pickem_events e on e.id = r.event_id
  left join ai on ai.event_id = r.event_id
  where pr.public_id = p_public_id
  order by e.starts_on desc;
$$;

revoke all on function public.pickem_leaderboard(uuid) from public;
revoke all on function public.pickem_season_leaderboard(integer) from public;
revoke all on function public.player_public_profile(text) from public;
revoke all on function public.pickem_player_history(text) from public;
grant execute on function public.pickem_leaderboard(uuid) to anon, authenticated;
grant execute on function public.pickem_season_leaderboard(integer) to anon, authenticated;
grant execute on function public.player_public_profile(text) to anon, authenticated;
grant execute on function public.pickem_player_history(text) to anon, authenticated;
