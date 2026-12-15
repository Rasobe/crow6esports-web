/** Normas de un torneo nuevo si no hay plantilla por defecto. Cada torneo guarda las suyas. */
export const DEFAULT_TOURNAMENT_RULES = `## Check-in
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
Ante cualquier problema, llamad a un admin desde la página del partido. Su decisión es definitiva.`;
