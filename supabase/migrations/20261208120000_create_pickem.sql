-- Pick'em RLCS: events, teams, bracket series, predictions (users and AI) and profiles.
-- The server writes events, teams, series, AI predictions and points with the service role key
-- (it bypasses RLS). Signed-in users may only write their own predictions, and only before the
-- series starts. Points and bracket progress are never written from the browser.

create table public.pickem_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name text not null check (char_length(name) between 1 and 120),
  starts_on date not null,
  ends_on date not null,
  format text not null check (format in ('single_elim', 'double_elim')),
  status text not null default 'draft' check (status in ('draft', 'open', 'live', 'finished')),
  check (ends_on >= starts_on)
);

create table public.pickem_teams (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.pickem_events (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  logo_url text check (logo_url is null or logo_url ~ '^(https://|/)'),
  region text not null check (char_length(region) between 1 and 20),
  seed integer not null check (seed > 0),
  players jsonb not null
    check (jsonb_typeof(players) = 'array' and jsonb_array_length(players) between 3 and 4),
  unique (event_id, seed),
  unique (event_id, name)
);

-- The server generates the ids so a whole bracket, with its pointers, goes in one insert.
create table public.pickem_series (
  id uuid primary key,
  event_id uuid not null references public.pickem_events (id) on delete cascade,
  side text not null check (side in ('upper', 'lower', 'final')),
  round integer not null check (round > 0),
  position integer not null check (position >= 0),
  best_of integer not null check (best_of in (3, 5, 7)),
  team_a_id uuid references public.pickem_teams (id) on delete set null,
  team_b_id uuid references public.pickem_teams (id) on delete set null,
  starts_at timestamptz,
  score_a integer check (score_a >= 0),
  score_b integer check (score_b >= 0),
  winner_id uuid references public.pickem_teams (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'live', 'finished')),
  next_winner_series_id uuid references public.pickem_series (id) on delete set null,
  next_winner_slot text check (next_winner_slot in ('a', 'b')),
  next_loser_series_id uuid references public.pickem_series (id) on delete set null,
  next_loser_slot text check (next_loser_slot in ('a', 'b')),
  unique (event_id, side, round, position),
  check ((next_winner_series_id is null) = (next_winner_slot is null)),
  check ((next_loser_series_id is null) = (next_loser_slot is null)),
  check (
    status <> 'finished'
    or (winner_id is not null and score_a is not null and score_b is not null)
  )
);

create table public.pickem_predictions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  user_id uuid not null references auth.users (id) on delete cascade,
  series_id uuid not null references public.pickem_series (id) on delete cascade,
  winner_id uuid not null references public.pickem_teams (id) on delete cascade,
  score_a integer not null check (score_a >= 0),
  score_b integer not null check (score_b >= 0),
  points integer check (points >= 0),
  unique (user_id, series_id)
);

create index pickem_predictions_series_id_idx on public.pickem_predictions (series_id);

create table public.pickem_ai_predictions (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null unique references public.pickem_series (id) on delete cascade,
  winner_id uuid not null references public.pickem_teams (id) on delete cascade,
  score_a integer not null check (score_a >= 0),
  score_b integer not null check (score_b >= 0),
  confidence integer not null check (confidence between 0 and 100),
  reason_es text not null check (char_length(reason_es) <= 280),
  reason_en text not null check (char_length(reason_en) <= 280),
  generated_at timestamptz not null default now(),
  points integer check (points >= 0)
);

create table public.pickem_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  discord_name text not null check (char_length(discord_name) between 1 and 64),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  -- Aceptación de las bases y declaración de tener 14 años o más, con su fecha.
  accepted_terms_at timestamptz not null
);

-- Row level security ---------------------------------------------------------------------

alter table public.pickem_events enable row level security;
alter table public.pickem_teams enable row level security;
alter table public.pickem_series enable row level security;
alter table public.pickem_predictions enable row level security;
alter table public.pickem_ai_predictions enable row level security;
alter table public.pickem_profiles enable row level security;

-- Nothing is writable by default; each policy below opens only what it needs.
revoke all on
  public.pickem_events,
  public.pickem_teams,
  public.pickem_series,
  public.pickem_predictions,
  public.pickem_ai_predictions,
  public.pickem_profiles
from anon, authenticated;

grant select on
  public.pickem_events,
  public.pickem_teams,
  public.pickem_series,
  public.pickem_ai_predictions
to anon, authenticated;

-- Draft events stay private until the admin opens them.
create function public.pickem_event_is_public(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pickem_events e where e.id = p_event_id and e.status <> 'draft'
  );
$$;

create policy "public events are readable" on public.pickem_events
  for select to anon, authenticated using (status <> 'draft');

create policy "teams of public events are readable" on public.pickem_teams
  for select to anon, authenticated using (public.pickem_event_is_public(event_id));

create policy "series of public events are readable" on public.pickem_series
  for select to anon, authenticated using (public.pickem_event_is_public(event_id));

create policy "ai predictions of public events are readable" on public.pickem_ai_predictions
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.pickem_series s
      where s.id = series_id and public.pickem_event_is_public(s.event_id)
    )
  );

-- A prediction is valid only while its series is open: pending, not started, the winner is one
-- of its two teams and the score is a final score of its format that matches that winner.
create function public.pickem_prediction_is_open(
  p_series_id uuid,
  p_winner_id uuid,
  p_score_a integer,
  p_score_b integer
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.pickem_series s
    where s.id = p_series_id
      and s.status = 'pending'
      and (s.starts_at is null or s.starts_at > now())
      and s.team_a_id is not null
      and s.team_b_id is not null
      and p_winner_id in (s.team_a_id, s.team_b_id)
      and greatest(p_score_a, p_score_b) = (s.best_of + 1) / 2
      and least(p_score_a, p_score_b) < (s.best_of + 1) / 2
      and (p_score_a > p_score_b) = (p_winner_id = s.team_a_id)
      and public.pickem_event_is_public(s.event_id)
  );
$$;

grant select on public.pickem_predictions to authenticated;
grant insert (user_id, series_id, winner_id, score_a, score_b) on public.pickem_predictions
  to authenticated;
grant update (winner_id, score_a, score_b) on public.pickem_predictions to authenticated;

create policy "users read their own predictions" on public.pickem_predictions
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "users add predictions before the series starts" on public.pickem_predictions
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and public.pickem_prediction_is_open(series_id, winner_id, score_a, score_b)
  );

create policy "users change predictions before the series starts" on public.pickem_predictions
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and public.pickem_prediction_is_open(series_id, winner_id, score_a, score_b)
  )
  with check (
    (select auth.uid()) = user_id
    and public.pickem_prediction_is_open(series_id, winner_id, score_a, score_b)
  );

grant select on public.pickem_profiles to authenticated;
grant insert (user_id, discord_name, avatar_url, accepted_terms_at) on public.pickem_profiles
  to authenticated;
grant update (discord_name, avatar_url) on public.pickem_profiles to authenticated;

create policy "users read their own profile" on public.pickem_profiles
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "users create their own profile" on public.pickem_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "users update their own profile" on public.pickem_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Leaderboard ----------------------------------------------------------------------------

-- Public ranking of an event with the AI as one more row. It exposes only nick, avatar and
-- totals: never user ids nor individual predictions.
create function public.pickem_leaderboard(p_event_id uuid)
returns table (
  display_name text,
  avatar_url text,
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
  select ranked.display_name, ranked.avatar_url, ranked.is_ai, ranked.points, ranked.hits,
    ranked.picks
  from (
    select pr.discord_name as display_name, pr.avatar_url, false as is_ai,
      coalesce(sum(p.points), 0) as points,
      count(*) filter (where p.points > 0) as hits,
      count(*) as picks
    from public.pickem_predictions p
    join public.pickem_series s on s.id = p.series_id
    join public.pickem_profiles pr on pr.user_id = p.user_id
    where s.event_id = p_event_id
    group by p.user_id, pr.discord_name, pr.avatar_url

    union all

    select 'IA', null, true,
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

revoke all on function public.pickem_event_is_public(uuid) from public;
revoke all on function public.pickem_prediction_is_open(uuid, uuid, integer, integer) from public;
revoke all on function public.pickem_leaderboard(uuid) from public;
grant execute on function public.pickem_event_is_public(uuid) to anon, authenticated;
grant execute on function public.pickem_prediction_is_open(uuid, uuid, integer, integer)
  to authenticated;
grant execute on function public.pickem_leaderboard(uuid) to anon, authenticated;
