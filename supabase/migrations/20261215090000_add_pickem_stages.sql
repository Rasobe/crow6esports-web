-- Pick'em por fases: un evento se divide en fases (grupos, cuadro). En una fase de grupos cada
-- jugador ordena los equipos de cada grupo antes de que empiece; se puntúa 1 por acertar la zona
-- final de cada equipo (pasa directo / a playoffs / fuera) y 1 más por la posición exacta.
-- Es aditiva: los eventos que ya existen pasan a tener una sola fase de cuadro y siguen igual.

create table public.pickem_stages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.pickem_events (id) on delete cascade,
  position integer not null check (position >= 0),
  kind text not null check (kind in ('groups', 'bracket')),
  name text not null check (char_length(name) between 1 and 60),
  starts_at timestamptz,
  bracket_format text check (bracket_format in ('single_elim', 'double_elim')),
  zones jsonb not null default '[]' check (jsonb_typeof(zones) = 'array'),
  -- De qué plaza de grupo sale cada seed del cuadro: {"1": "A1", "2": "B1", ...}
  seed_map jsonb check (seed_map is null or jsonb_typeof(seed_map) = 'object'),
  created_at timestamptz not null default now(),
  unique (event_id, position),
  check ((kind = 'bracket') = (bracket_format is not null))
);

create table public.pickem_groups (
  id uuid primary key default gen_random_uuid(),
  stage_id uuid not null references public.pickem_stages (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  position integer not null check (position >= 0),
  team_ids uuid[] not null check (cardinality(team_ids) between 2 and 32),
  -- Clasificación final, en orden; null hasta que el admin la introduce
  standings uuid[],
  unique (stage_id, position),
  check (
    standings is null
    or (cardinality(standings) = cardinality(team_ids)
      and standings @> team_ids and team_ids @> standings)
  )
);

create table public.pickem_group_predictions (
  user_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid not null references public.pickem_groups (id) on delete cascade,
  team_order uuid[] not null,
  points integer check (points >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, group_id)
);

create table public.pickem_ai_group_predictions (
  group_id uuid primary key references public.pickem_groups (id) on delete cascade,
  team_order uuid[] not null,
  reason_es text not null check (char_length(reason_es) <= 400),
  reason_en text not null check (char_length(reason_en) <= 400),
  points integer check (points >= 0),
  created_at timestamptz not null default now()
);

alter table public.pickem_series
  add column stage_id uuid references public.pickem_stages (id) on delete cascade;

create index pickem_stages_event_idx on public.pickem_stages (event_id);
create index pickem_groups_stage_idx on public.pickem_groups (stage_id);
create index pickem_group_predictions_group_idx on public.pickem_group_predictions (group_id);
create index pickem_series_stage_idx on public.pickem_series (stage_id);

-- Cada evento existente pasa a tener una fase de cuadro con su formato. Repetible sin duplicar.
insert into public.pickem_stages (event_id, position, kind, name, bracket_format)
select e.id, 0, 'bracket', 'Playoffs', e.format
from public.pickem_events e
where not exists (select 1 from public.pickem_stages st where st.event_id = e.id);

update public.pickem_series s
set stage_id = st.id
from public.pickem_stages st
where st.event_id = s.event_id and st.kind = 'bracket' and s.stage_id is null;

-- Puntos de un orden pronosticado. Misma regla que scoreGroupPick en
-- src/domain/pickem/pickem-stage.ts: si cambia una, hay que cambiar la otra.
create function public.pickem_group_pick_points(p_order uuid[], p_group_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when g.standings is null then null
    else (
      select coalesce(sum(
        case
          when predicted_zone.key is not null and predicted_zone.key = real_zone.key
            then 1 + case when picked.pos = real.pos then 1 else 0 end
          else 0
        end
      ), 0)::integer
      from unnest(p_order) with ordinality as picked (team_id, pos)
      join unnest(g.standings) with ordinality as real (team_id, pos)
        on real.team_id = picked.team_id
      left join lateral (
        select z ->> 'key' as key
        from jsonb_array_elements(st.zones) z
        where picked.pos between (z ->> 'from')::integer and (z ->> 'to')::integer
        limit 1
      ) predicted_zone on true
      left join lateral (
        select z ->> 'key' as key
        from jsonb_array_elements(st.zones) z
        where real.pos between (z ->> 'from')::integer and (z ->> 'to')::integer
        limit 1
      ) real_zone on true
    )
  end
  from public.pickem_groups g
  join public.pickem_stages st on st.id = g.stage_id
  where g.id = p_group_id;
$$;

create function public.pickem_set_group_pick_points()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.points := public.pickem_group_pick_points(new.team_order, new.group_id);
  return new;
end;
$$;

create function public.pickem_touch_group_prediction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger pickem_group_predictions_points
  before insert or update on public.pickem_group_predictions
  for each row execute function public.pickem_set_group_pick_points();

create trigger pickem_group_predictions_touch
  before update of team_order on public.pickem_group_predictions
  for each row execute function public.pickem_touch_group_prediction();

create trigger pickem_ai_group_predictions_points
  before insert or update on public.pickem_ai_group_predictions
  for each row execute function public.pickem_set_group_pick_points();

-- Al guardar o corregir la clasificación de un grupo se repuntúan sus pronósticos
create function public.pickem_rescore_group()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pickem_group_predictions set points = null where group_id = new.id;
  update public.pickem_ai_group_predictions set points = null where group_id = new.id;
  return null;
end;
$$;

create trigger pickem_groups_rescore
  after update of standings on public.pickem_groups
  for each row execute function public.pickem_rescore_group();

-- Si se corrigen las zonas de la fase, se repuntúan todos sus grupos
create function public.pickem_rescore_stage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pickem_group_predictions gp set points = null
  from public.pickem_groups g where g.id = gp.group_id and g.stage_id = new.id;
  update public.pickem_ai_group_predictions ap set points = null
  from public.pickem_groups g where g.id = ap.group_id and g.stage_id = new.id;
  return null;
end;
$$;

create trigger pickem_stages_rescore
  after update of zones on public.pickem_stages
  for each row execute function public.pickem_rescore_stage();

revoke all on function public.pickem_group_pick_points(uuid[], uuid) from public;
revoke all on function public.pickem_set_group_pick_points() from public;
revoke all on function public.pickem_touch_group_prediction() from public;
revoke all on function public.pickem_rescore_group() from public;
revoke all on function public.pickem_rescore_stage() from public;

-- Permisos: como el resto del Pick'em, nada se puede escribir salvo lo que abre cada política.
alter table public.pickem_stages enable row level security;
alter table public.pickem_groups enable row level security;
alter table public.pickem_group_predictions enable row level security;
alter table public.pickem_ai_group_predictions enable row level security;

revoke all on
  public.pickem_stages,
  public.pickem_groups,
  public.pickem_group_predictions,
  public.pickem_ai_group_predictions
from anon, authenticated;

grant select on
  public.pickem_stages,
  public.pickem_groups,
  public.pickem_ai_group_predictions
to anon, authenticated;

create policy "stages of public events are readable" on public.pickem_stages
  for select to anon, authenticated using (public.pickem_event_is_public(event_id));

create policy "groups of public events are readable" on public.pickem_groups
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.pickem_stages st
      where st.id = stage_id and public.pickem_event_is_public(st.event_id)
    )
  );

create policy "ai group predictions of public events are readable"
  on public.pickem_ai_group_predictions
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.pickem_groups g
      join public.pickem_stages st on st.id = g.stage_id
      where g.id = group_id and public.pickem_event_is_public(st.event_id)
    )
  );

-- Un pronóstico de grupo vale mientras la fase no ha empezado y el orden tiene exactamente los
-- equipos del grupo, cada uno una vez.
create function public.pickem_group_prediction_is_open(p_group_id uuid, p_order uuid[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.pickem_groups g
    join public.pickem_stages st on st.id = g.stage_id
    where g.id = p_group_id
      and st.kind = 'groups'
      and (st.starts_at is null or st.starts_at > now())
      and g.standings is null
      and cardinality(p_order) = cardinality(g.team_ids)
      and p_order @> g.team_ids
      and g.team_ids @> p_order
      and public.pickem_event_is_public(st.event_id)
  );
$$;

revoke all on function public.pickem_group_prediction_is_open(uuid, uuid[]) from public;
grant execute on function public.pickem_group_prediction_is_open(uuid, uuid[]) to authenticated;

grant select on public.pickem_group_predictions to authenticated;
grant insert (user_id, group_id, team_order) on public.pickem_group_predictions to authenticated;
grant update (team_order) on public.pickem_group_predictions to authenticated;

create policy "users read their own group predictions" on public.pickem_group_predictions
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "users add group predictions before the stage starts"
  on public.pickem_group_predictions
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and public.pickem_group_prediction_is_open(group_id, team_order)
  );

create policy "users change group predictions before the stage starts"
  on public.pickem_group_predictions
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and public.pickem_group_prediction_is_open(group_id, team_order)
  )
  with check (
    (select auth.uid()) = user_id
    and public.pickem_group_prediction_is_open(group_id, team_order)
  );

-- Rankings: los puntos de grupos suman al total. Aciertos y predicciones siguen contando solo
-- series, que es lo que muestran. Mismas columnas que antes, para no romper el código desplegado.
create or replace function public.pickem_leaderboard(p_event_id uuid)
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
  with user_rows as (
    select p.user_id, p.points, true as is_series
    from public.pickem_predictions p
    join public.pickem_series s on s.id = p.series_id
    where s.event_id = p_event_id
    union all
    select gp.user_id, gp.points, false
    from public.pickem_group_predictions gp
    join public.pickem_groups g on g.id = gp.group_id
    join public.pickem_stages st on st.id = g.stage_id
    where st.event_id = p_event_id
  ),
  ai_rows as (
    select a.points, true as is_series
    from public.pickem_ai_predictions a
    join public.pickem_series s on s.id = a.series_id
    where s.event_id = p_event_id
    union all
    select ag.points, false
    from public.pickem_ai_group_predictions ag
    join public.pickem_groups g on g.id = ag.group_id
    join public.pickem_stages st on st.id = g.stage_id
    where st.event_id = p_event_id
  )
  select ranked.display_name, ranked.avatar_url, ranked.public_id, ranked.is_ai, ranked.points,
    ranked.hits, ranked.picks
  from (
    select pr.display_name, pr.avatar_url, pr.public_id, false as is_ai,
      coalesce(sum(u.points), 0) as points,
      count(*) filter (where u.is_series and u.points > 0) as hits,
      count(*) filter (where u.is_series) as picks
    from user_rows u
    join public.pickem_profiles pp on pp.user_id = u.user_id
    join public.profiles pr on pr.user_id = u.user_id
    group by u.user_id, pr.display_name, pr.avatar_url, pr.public_id

    union all

    select 'IA', null, null, true,
      coalesce(sum(a.points), 0),
      count(*) filter (where a.is_series and a.points > 0),
      count(*) filter (where a.is_series)
    from ai_rows a
    having count(*) > 0
  ) ranked
  where public.pickem_event_is_public(p_event_id)
  order by ranked.points desc, ranked.hits desc, ranked.display_name;
$$;

create or replace function public.pickem_season_leaderboard(p_season integer)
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
  with season_events as (
    select e.id from public.pickem_events e
    where e.season = p_season and e.status <> 'draft'
  ),
  user_rows as (
    select p.user_id, p.points, true as is_series
    from public.pickem_predictions p
    join public.pickem_series s on s.id = p.series_id
    where s.event_id in (select id from season_events)
    union all
    select gp.user_id, gp.points, false
    from public.pickem_group_predictions gp
    join public.pickem_groups g on g.id = gp.group_id
    join public.pickem_stages st on st.id = g.stage_id
    where st.event_id in (select id from season_events)
  ),
  ai_rows as (
    select a.points, true as is_series
    from public.pickem_ai_predictions a
    join public.pickem_series s on s.id = a.series_id
    where s.event_id in (select id from season_events)
    union all
    select ag.points, false
    from public.pickem_ai_group_predictions ag
    join public.pickem_groups g on g.id = ag.group_id
    join public.pickem_stages st on st.id = g.stage_id
    where st.event_id in (select id from season_events)
  )
  select ranked.display_name, ranked.avatar_url, ranked.public_id, ranked.is_ai, ranked.points,
    ranked.hits, ranked.picks
  from (
    select pr.display_name, pr.avatar_url, pr.public_id, false as is_ai,
      coalesce(sum(u.points), 0) as points,
      count(*) filter (where u.is_series and u.points > 0) as hits,
      count(*) filter (where u.is_series) as picks
    from user_rows u
    join public.pickem_profiles pp on pp.user_id = u.user_id
    join public.profiles pr on pr.user_id = u.user_id
    group by u.user_id, pr.display_name, pr.avatar_url, pr.public_id

    union all

    select 'IA', null, null, true,
      coalesce(sum(a.points), 0),
      count(*) filter (where a.is_series and a.points > 0),
      count(*) filter (where a.is_series)
    from ai_rows a
    having count(*) > 0
  ) ranked
  order by ranked.points desc, ranked.hits desc, ranked.display_name;
$$;

create or replace function public.pickem_player_history(p_public_id text)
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
  with user_rows as (
    select s.event_id, p.user_id, p.points, true as is_series
    from public.pickem_predictions p
    join public.pickem_series s on s.id = p.series_id
    union all
    select st.event_id, gp.user_id, gp.points, false
    from public.pickem_group_predictions gp
    join public.pickem_groups g on g.id = gp.group_id
    join public.pickem_stages st on st.id = g.stage_id
  ),
  totals as (
    select u.event_id, u.user_id,
      coalesce(sum(u.points), 0) as points,
      count(*) filter (where u.is_series and u.points > 0) as hits,
      count(u.points) filter (where u.is_series) as decided
    from user_rows u
    join public.pickem_events e on e.id = u.event_id
    join public.pickem_profiles pp on pp.user_id = u.user_id
    where e.status <> 'draft'
    group by u.event_id, u.user_id
  ),
  ranked as (
    select totals.*,
      rank() over (partition by event_id order by points desc, hits desc) as rank,
      count(*) over (partition by event_id) as players
    from totals
  ),
  ai as (
    select rows.event_id, coalesce(sum(rows.points), 0) as points
    from (
      select s.event_id, a.points
      from public.pickem_ai_predictions a
      join public.pickem_series s on s.id = a.series_id
      union all
      select st.event_id, ag.points
      from public.pickem_ai_group_predictions ag
      join public.pickem_groups g on g.id = ag.group_id
      join public.pickem_stages st on st.id = g.stage_id
    ) rows
    group by rows.event_id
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
