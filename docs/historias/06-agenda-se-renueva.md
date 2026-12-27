# Historia 06: la agenda demo se renueva sola

> Estado: **aprobada** (2026-12-26). Orden 06a → 06b → 06c. Rama `feat/agenda-se-renueva`.
> Decisiones (2026-12-26): opción A (completar al arrancar) + una tarea diaria interna, las dos con la misma función, que solo crea lo que falta. Ventana: desde mañana y por 14 días, igual que el seed. Las reservas demo quedan fuera (van al backlog). Se acepta la sugerencia 1: el seed usa la misma función de bloques. La sugerencia 2 (regla única en la base) va al backlog. Se agrega a la 06b un criterio: el arranque y la tarea diaria no corren la función dos veces en paralelo (candado en memoria).
> Contexto: el último bootstrap en producción fue el 2026-12-26. Pasados 14 días, la demo se queda sin horarios. En Render gratis el servicio se duerme cuando no tiene visitas, así que un cron interno no corre mientras duerme.

## Datos del código que cambian el plan
- El seed crea 12 bloques por médico y por día, desde mañana y por 14 días (`DEMO_DAYS_AHEAD`), contados desde el día en que corre. Antes de crear, revisa los bloques que ya existen (clave inicio|fin|modalidad), así que no duplica si se corre dos veces.
- El seed completo no sirve para renovar: las 4 reservas demo se ubican "a N días de hoy", y cada día que corra le crearía 4 reservas nuevas al paciente demo. La renovación genera solo bloques.
- Los bloques se arman con `setHours` en la hora local (`TZ=America/Santiago` en Render) y se guardan en UTC (`timezone: 'Z'`, 05f). Si la renovación usa esa misma forma de armar las horas, las 09:00 siguen siendo 09:00 de Chile, también en los cambios de horario.
- La base no tiene una regla que impida bloques repetidos. El único freno es la revisión que hace el código antes de crear.
- El backend ya tiene un scheduler (`@Cron` del pastillero), así que una tarea diaria no necesita dependencias nuevas.

## Opciones consideradas
- **A) Al arrancar** (elegida): Render gratis se reinicia con la primera visita después de dormirse, así que casi toda visita "fría" renueva la agenda. No cubre el caso de que el servicio pase más de 7 días seguidos despierto: eso lo cubre la tarea diaria (06b).
- **B) Al consultar la agenda**: varias rutas muestran horarios (agenda, médicos, fechas disponibles), así que habría que tocarlas todas. Las lecturas se harían más lentas, y dos visitas al mismo tiempo podrían crear duplicados. Descartada.
- **C) Job externo** (GitHub Actions, cron-job.org): agrega otro servicio, un secreto y una ruta nueva que proteger, y despierta el servicio aunque nadie mire. Descartada.

## División
- **06a · Completar la agenda al arrancar** (código + e2e).
- **06b · Completar la agenda cada día mientras está despierto, con candado** (código + tests).
- **06c · Verificación a mano en producción** (checklist).

## Backlog (para el tracker)
- 06a. Como responsable de la demo, quiero que al arrancar el backend se creen los días de agenda que falten, para que quien abra el link después de días sin visitas vea horarios disponibles.
- 06b. Como responsable de la demo, quiero que la agenda también se complete una vez al día mientras el servicio sigue despierto, para que no se acabe si la demo tiene visitas seguidas.
- 06c. Como responsable de la demo, quiero comprobar en Render que la agenda se renovó sola, para compartir el link con confianza.
- **Reservas demo que se renuevan** (historia aparte, sin número; anotada el 2026-12-26). Como visitante de la demo, quiero que el paciente demo siempre tenga reservas futuras, para ver "Mis reservas" y telemedicina con datos. Hoy las 4 reservas demo quedan en el pasado con el tiempo, y reutilizar el seed las duplicaría cada día.
- **Regla única contra bloques duplicados** (historia aparte, sin número; anotada el 2026-12-26). Como responsable de la demo, quiero que la base impida dos bloques iguales (médico + inicio + modalidad), para que un duplicado sea imposible y no dependa solo del código. Antes hay que limpiar los posibles repetidos de TiDB.
- **Conteo de disponibles del seed** (historia aparte, sin número; anotado el 2026-12-27, al caracterizar el seed en la 06a). Como responsable de la demo, quiero que la respuesta del seed diga cuántos horarios quedan realmente disponibles, para confiar en lo que reporta. La primera vez responde 1008 disponibles (672 presenciales, 336 de telemedicina) cuando son 1004 (670, 334): cuenta antes de crear las 4 reservas demo. La segunda vez responde bien. El test de caracterización de la 06a fija hoy el número incorrecto: al corregirlo hay que cambiar ese test, con aprobación.

---

## Historia (06a)
Como responsable de la demo, quiero que al arrancar el backend se creen los días de agenda que falten, para que quien abra el link después de días sin visitas vea horarios disponibles.

## Criterios de aceptación
- [ ] Dada una demo ya creada cuya agenda termina antes de los próximos 14 días, cuando el backend arranca, entonces cada médico demo tiene sus 12 horarios por día desde mañana y por 14 días, a la misma hora de Chile que hoy (09:00 sigue siendo 09:00).
- [ ] Dado que ya existen horarios (libres o reservados) para algunos de esos días, cuando el backend arranca una o varias veces, entonces no aparecen horarios repetidos y los reservados siguen reservados.
- [ ] Dada una base vacía (sin bootstrap), cuando el backend arranca, entonces no se crea nada: ni médicos, ni usuarios, ni horarios.

## Plan
- Separar del seed la parte que genera los bloques, y que el seed la use (sugerencia 1).
- Al terminar de arrancar, buscar los médicos demo. Si existen, completar los bloques que falten en la ventana de mañana + 14 días.
- Que la primera visita no espere, y que si falla quede una advertencia en el log sin botar la app.
- e2e con `TZ=America/Santiago`.

## Fuera de alcance
- Reservas demo nuevas (backlog).
- Borrar los bloques pasados (unas 72 filas por día; no molesta en la demo).
- Regla única en la base (backlog).
- El refactor "una función común para el día".

---

## Historia (06b)
Como responsable de la demo, quiero que la agenda también se complete una vez al día mientras el servicio sigue despierto, para que no se acabe si la demo tiene visitas seguidas.

## Criterios de aceptación
- [ ] Dado el servicio despierto desde hace días, cuando llega la hora diaria (madrugada de Chile), entonces se completan los horarios que faltan, igual que al arrancar.
- [ ] Dado que la tarea diaria corre el mismo día en que el backend arrancó, cuando termina, entonces no hay horarios repetidos.
- [ ] Dado que la renovación ya está corriendo (por el arranque o por la tarea diaria), cuando se pide otra vez, entonces no corre una segunda en paralelo (candado en memoria) y no aparecen horarios repetidos.

## Plan
- Una tarea diaria con zona `America/Santiago` que llama a la misma función de la 06a.
- Un candado en memoria: si ya hay una renovación en curso, la segunda llamada no arranca otra.
- Tests que llaman a la tarea directamente (sin esperar al reloj), más uno que pide dos renovaciones a la vez.

## Fuera de alcance
- Job externo, pings para mantener el servicio despierto, ruta nueva.
- Un candado entre varias instancias (Render gratis corre una sola).

---

## Historia (06c)
Como responsable de la demo, quiero comprobar en Render que la agenda se renovó sola, para compartir el link con confianza.

## Criterios de aceptación
- [ ] Dado que pasó al menos un día desde el último deploy y el servicio se durmió, cuando abro la demo en Vercel, entonces veo horarios hasta 14 días desde mañana, a las 09:00 de Chile, sin repetidos.

## Plan
- Desplegar, esperar un día (o a que se duerma), abrir la agenda y revisar el último día disponible y las horas. Revisar que el log de Render no tenga advertencias de la renovación.
