-- Los torneos se revisan cada minuto: el plan de Vercel solo deja lanzar el tick cada 15, así que
-- lo llama pg_cron. La URL y la clave se guardan en Vault, nunca en una migración:
--   select vault.create_secret('https://crow6esports.com/api/cron/minute', 'cron_minute_url');
--   select vault.create_secret('<CRON_SECRET de Vercel>', 'cron_secret');
-- Sin esos dos secretos la tarea no hace nada, y el tick de Vercel sigue revisando los torneos.

-- Plazos vencidos de los que ya se ha avisado al staff: uno por partido, motivo y vencimiento
create table public.tournament_escalations (
  match_id uuid not null references public.tournament_matches (id) on delete cascade,
  reason text not null check (reason in ('conflict', 'no_show')),
  due_at timestamptz not null,
  notified_at timestamptz not null default now(),
  primary key (match_id, reason, due_at)
);

alter table public.tournament_escalations enable row level security;
revoke all on public.tournament_escalations from anon, authenticated;

-- True solo para quien lo apunta primero: dos ejecuciones a la vez no avisan dos veces
create function public.claim_tournament_escalation(p_match_id uuid, p_reason text, p_due_at timestamptz)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tournament_escalations (match_id, reason, due_at)
  values (p_match_id, p_reason, p_due_at)
  on conflict do nothing;
  return found;
end;
$$;

revoke all on function public.claim_tournament_escalation(uuid, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.claim_tournament_escalation(uuid, text, timestamptz) to service_role;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create function public.call_minute_cron()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'cron_minute_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret');
begin
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_get(
    url := v_url,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 55000
  );
end;
$$;

revoke all on function public.call_minute_cron() from public, anon, authenticated;

select cron.schedule('tournaments-minute', '* * * * *', 'select public.call_minute_cron()');

-- pg_cron guarda cada ejecución para siempre: con una por minuto, basta una semana
select cron.schedule(
  'cron-history-cleanup',
  '30 4 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$
);
