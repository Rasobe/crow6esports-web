-- El staff del panel aparte de los superadmins (ADMIN_EMAILS): cada uno con su rol.
-- Solo lo lee y lo cambia el servidor.
create table public.admin_staff (
  email text primary key check (email = lower(email) and char_length(email) between 3 and 254),
  role text not null check (role in ('tournaments')),
  created_at timestamptz not null default now()
);

alter table public.admin_staff enable row level security;
revoke all on public.admin_staff from anon, authenticated;

-- La cuenta de un email, para cambiarle la contraseña. auth.users solo lo lee el servidor.
create function public.admin_user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1;
$$;

revoke all on function public.admin_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.admin_user_id_by_email(text) to service_role;
