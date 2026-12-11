-- Listado público de jugadores para /players: lo mismo que ya enseña cada perfil, sin datos de cuenta
create function public.player_directory()
returns table (
  public_id text,
  display_name text,
  avatar_url text,
  created_at timestamptz,
  ranks jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    pr.public_id,
    pr.display_name,
    pr.avatar_url,
    pr.created_at,
    coalesce(
      jsonb_agg(
        jsonb_build_object('playlist', r.playlist, 'rank', r.rank, 'updated_at', r.updated_at)
      ) filter (where r.user_id is not null),
      '[]'::jsonb
    ) as ranks
  from public.profiles pr
  left join public.profile_ranks r on r.user_id = pr.user_id
  where pr.public_id is not null
  group by pr.user_id, pr.public_id, pr.display_name, pr.avatar_url, pr.created_at
  order by pr.created_at
  limit 1000;
$$;

revoke all on function public.player_directory() from public;
grant execute on function public.player_directory() to anon, authenticated;
