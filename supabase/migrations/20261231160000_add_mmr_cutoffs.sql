-- Los cortes de MMR de cada rango, editables por el superadmin desde el panel. Sin filas, la web
-- usa los del código (config/rl-ranks.ts). Solo los toca el servidor con la clave de servicio.
create table public.mmr_cutoffs (
  playlist text primary key check (playlist in ('1v1', '2v2', '3v3')),
  -- El MMR mínimo de cada rango, de Bronce I a Supersonic Legend
  cutoffs integer[] not null check (cardinality(cutoffs) = 22 and cutoffs[1] = 0),
  updated_at timestamptz not null default now(),
  updated_by text not null
);

alter table public.mmr_cutoffs enable row level security;
revoke all on public.mmr_cutoffs from anon, authenticated;

-- Al recalcular los peaks con una tabla nueva, el servidor cambia el rango sin tocar el MMR: eso
-- no es un cambio del jugador y no debe devolver su revisión a pendiente. Si es el propio jugador
-- quien cambia el rango, sí.
create or replace function public.rank_review_on_ranks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.mmr is not distinct from new.mmr
    and (old.rank is not distinct from new.rank or (select auth.uid()) is null) then
    return null;
  end if;
  perform public.rank_review_reset(coalesce(new.user_id, old.user_id));
  return null;
end;
$$;
