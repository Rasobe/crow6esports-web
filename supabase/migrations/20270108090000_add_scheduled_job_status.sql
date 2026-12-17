-- Estado de las tareas programadas (los cron de Vercel): cuándo se ejecutó cada una por última vez,
-- si fue bien y desde cuándo falla. Lo enseña el panel y sirve para avisar al staff solo al
-- empezar a fallar y al recuperarse, no en cada ejecución.

create table public.scheduled_job_status (
  job text primary key check (char_length(job) between 1 and 40),
  last_run_at timestamptz not null,
  last_ok_at timestamptz,
  -- Null mientras funciona; con valor, la primera ejecución fallida seguida
  failing_since timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 500)
);

-- Solo el servidor, con la clave de servicio: ni los jugadores ni el staff lo leen directamente
alter table public.scheduled_job_status enable row level security;
revoke all on public.scheduled_job_status from public, anon, authenticated;
