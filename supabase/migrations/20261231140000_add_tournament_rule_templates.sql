-- Plantillas de normas: el staff las escribe una vez y las usa en cada torneo.
-- Solo las lee y las cambia el servidor.
create table public.tournament_rule_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  rules text not null default '' check (char_length(rules) <= 20000),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Como mucho una por defecto
create unique index tournament_rule_templates_default_key
  on public.tournament_rule_templates (is_default) where is_default;

alter table public.tournament_rule_templates enable row level security;
revoke all on public.tournament_rule_templates from anon, authenticated;

insert into public.tournament_rule_templates (name, rules, is_default)
values ('Normas estándar', $rules$## Check-in
Antes del torneo, el dueño o un mánager del equipo hace el check-in. Quien no lo haga se queda fuera.
En cada partido, los dos equipos confirman que están listos en la página del partido. Si un equipo no lo hace antes de que acabe la cortesía, pierde el partido.

## Sala
La página del partido indica qué equipo crea la sala y cuál se une, con el nombre y la contraseña.

## Desconexiones
Si alguien se desconecta antes del primer gol, se reinicia la partida.
Si pasa después del primer gol, se sigue jugando.

## Suplentes
Solo juegan los jugadores inscritos. Titulares y suplentes se cambian entre partida y partida. Para que entre alguien que no está inscrito, llamad a un admin.

## Resultados
Al terminar, cada equipo pone el resultado en la página del partido. Guardad una captura del marcador o la repetición (.replay) de cada partida: si los resultados no coinciden, es obligatoria. Si aun así seguís sin estar de acuerdo, decide un admin.

## Conducta
No se permiten insultos, trampas ni cuentas prestadas. Pueden suponer la descalificación.

## Administración
Ante cualquier problema, llamad a un admin desde la página del partido. Su decisión es definitiva.$rules$, true);
