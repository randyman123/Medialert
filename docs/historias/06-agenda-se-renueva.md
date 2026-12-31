# Historia 06: la agenda demo se renueva sola

> Estado: **✅ terminada** (2026-12-28). Aprobada el 2026-12-26; 06a, 06b y 06d terminadas el 2026-12-27; 06c el 2026-12-28. Orden 06a → 06b → 06c → 06d → repetir la 06c. Ramas: `feat/agenda-se-renueva` (06a y 06b, PR #5), `fix/horas-chile` (06d, PR #6) y `chore/diagnostico-agenda` (06c).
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
- **06a · Completar la agenda al arrancar** (código + e2e; ✅ terminada el 2026-12-27; verificada en producción el 2026-12-28, en la 06c).
- **06b · Completar la agenda cada día mientras está despierto, con candado** (código + tests; ✅ terminada el 2026-12-27; la tarea de las 03:15 no se puede observar en Render gratis, ver M5 de la 06c).
- **06c · Verificación a mano en producción** (checklist; ✅ terminada el 2026-12-28; el 2026-12-27, M3 encontró el problema de abajo y se repitió tras la 06d).
- **06d · Horas de Chile sin depender de la zona del proceso** (código + tests; agregada el 2026-12-27 tras la 06c; plan aprobado el 2026-12-27; rama `fix/horas-chile`; ✅ terminada el 2026-12-27). Decisiones: el borde del día (21:00–24:00 de Chile) se prueba solo con unitarios; el aviso de zona va solo en el log.

## Hallazgo de la 06c (2026-12-27)
- Lo que se vio (M3): como paciente, la agenda presencial mostraba horarios desde las 06:00 y 14 por día, en vez de 8 desde las 09:00.
- Diagnóstico (solo GET a rutas públicas de producción, los 6 médicos dan lo mismo): cada día del 27-12 al 09-01 tiene dos juegos. El del **bootstrap del 26-12** (ids bajos) está corrido 3 horas: guardó "09:00" como 09:00 UTC, que son las 06:00 de Chile. El de la **renovación** (ids 300xx y 600xx) está bien: 12:00Z = 09:00 de Chile. El 10-01, que solo creó la renovación, tiene 12 bloques correctos. No hay duplicados exactos: 11:00 y 11:30 coinciden en los dos juegos y la renovación no los repitió (22 por día en total; en presencial, 8 + 6 = 14).
- Causa probable, que los datos no permiten distinguir: el proceso que atendió el bootstrap corría en UTC (TZ guardada en Render sin reiniciar el servicio), o el bootstrap corrió con código anterior a la 05f (sin `timezone: 'Z'`). Se puede confirmar comparando las horas en Render → Events. *Dato de los logs de Render (revisado por Randy):* en el arranque del 26-12 a las 12:20:05, el log de Nest dice "12:20 PM", que coincide con la hora de Chile. O sea, ese proceso estaba en America/Santiago, y eso hace menos probable la causa "proceso en UTC". Gana fuerza la del código anterior a la 05f.
- **La verificación del 26-12 (05e, M3 de la 05f: "los bloques demo se siguen viendo a las 09:00") no lo detectó.** Con estos datos no pudo haber visto ese juego a las 09:00. Lección: verificar con datos (rutas públicas, totales y horas en UTC) y no solo mirando la pantalla.
- Otra observación, sin confirmar: el médico 3 tiene RESERVADO el 30-12 un bloque de la renovación que coincide con la reserva demo n.º 2 del seed. Puede ser que el seed corrió después de la renovación, o que un visitante reservó ese horario. Revisar "Mis reservas" del paciente demo.
- Plan: primero la 06d (prevención); después recrear TiDB + bootstrap y repetir la 06c.

## Backlog (para el tracker)
- 06a. Como responsable de la demo, quiero que al arrancar el backend se creen los días de agenda que falten, para que quien abra el link después de días sin visitas vea horarios disponibles.
- 06b. Como responsable de la demo, quiero que la agenda también se complete una vez al día mientras el servicio sigue despierto, para que no se acabe si la demo tiene visitas seguidas.
- 06c. Como responsable de la demo, quiero comprobar en Render que la agenda se renovó sola, para compartir el link con confianza.
- **Reservas demo que se renuevan** (historia aparte, sin número; anotada el 2026-12-26). Como visitante de la demo, quiero que el paciente demo siempre tenga reservas futuras, para ver "Mis reservas" y telemedicina con datos. Hoy las 4 reservas demo quedan en el pasado con el tiempo, y reutilizar el seed las duplicaría cada día.
- **Regla única contra bloques duplicados** (historia aparte, sin número; anotada el 2026-12-26). Como responsable de la demo, quiero que la base impida dos bloques iguales (médico + inicio + modalidad), para que un duplicado sea imposible y no dependa solo del código. Antes hay que limpiar los posibles repetidos de TiDB (con `synchronize: true`, crear el índice falla si ya hay duplicados). *(Ampliado el 2026-12-27, hallazgo 2 del code review de la 06.)* El candado de la 06b es en memoria y solo protege dentro de un proceso. Escenario concreto: en un deploy de Render, la instancia vieja y la nueva conviven unos momentos. Si eso coincide con las 03:15 de Chile, la vieja corre la tarea diaria y la nueva la renovación del arranque: las dos ven los mismos horarios faltantes y los insertan dos veces. Lo mismo pasa con un backend local apuntando a la misma base. El índice único (médico + inicio + modalidad) debe tratar el error de clave duplicada como "ese horario ya existe".
- **Conteo de disponibles del seed** (historia aparte, sin número; anotado el 2026-12-27, al caracterizar el seed en la 06a). Como responsable de la demo, quiero que la respuesta del seed diga cuántos horarios quedan realmente disponibles, para confiar en lo que reporta. La primera vez responde 1008 disponibles (672 presenciales, 336 de telemedicina) cuando son 1004 (670, 334): cuenta antes de crear las 4 reservas demo. La segunda vez responde bien. El test de caracterización de la 06a fija hoy el número incorrecto: al corregirlo hay que cambiar ese test, con aprobación.
- **Médicos demo identificados solo por nombre** (historia aparte, sin número; anotada el 2026-12-27, hallazgo 3 del code review de la 06). **Obligatoria antes de usar la app con datos reales.** Como responsable de la clínica, quiero que la renovación automática solo toque a los médicos de la demo, para que un médico real con el mismo nombre (por ejemplo, "Dra. Catalina Rojas") no reciba horarios que nunca configuró. Hoy la renovación (al arrancar y a las 03:15) busca a los médicos demo solo por `nombreCompleto`; el seed ya lo hacía así, pero antes solo corría a mano. Arreglo: filtrar también por el centro demo ("Centro Médico MediAlert"), o usar una marca de demo.
- **Problemas de lint que ya existían** (historia aparte, sin número; anotada el 2026-12-27, durante la 06d). Como desarrollador, quiero que `npx eslint "src/**/*.ts" "test/**/*.ts"` salga limpio, para que un problema nuevo no se esconda entre los viejos. Hoy marca 74 (69 errores y 5 warnings) en 26 archivos, ninguno de las historias 06: 46 de formato (`prettier/prettier`, se arreglan solos con `--fix`), 24 de tipos inseguros (`no-unsafe-member-access`/`-assignment`/`-call`/`-argument`), 4 `require-await`, 3 `no-unused-vars` y 1 sin regla. Están en autenticación, notificaciones (proveedores de WhatsApp), pastillero, reservas, mis-archivos, DTOs de actualización y stubs `*.spec.ts`. Ir por partes: primero `--fix` (solo formato, en un commit aparte); después los de tipos, módulo por módulo y con los tests en verde.

---

## Historia (06a)
Como responsable de la demo, quiero que al arrancar el backend se creen los días de agenda que falten, para que quien abra el link después de días sin visitas vea horarios disponibles.

## Criterios de aceptación
- [x] Dada una demo ya creada cuya agenda termina antes de los próximos 14 días, cuando el backend arranca, entonces cada médico demo tiene sus 12 horarios por día desde mañana y por 14 días, a la misma hora de Chile que hoy (09:00 sigue siendo 09:00).
- [x] Dado que ya existen horarios (libres o reservados) para algunos de esos días, cuando el backend arranca una o varias veces, entonces no aparecen horarios repetidos y los reservados siguen reservados.
- [x] Dada una base vacía (sin bootstrap), cuando el backend arranca, entonces no se crea nada: ni médicos, ni usuarios, ni horarios.
- [x] (agregado el 2026-12-26) Dado `AGENDA_RENOVACION_ENABLED=false`, cuando el backend arranca, entonces no se crea ningún horario. Sin la variable definida, la renovación queda encendida.

## Plan
- Separar del seed la parte que genera los bloques, y que el seed la use (sugerencia 1).
- Al terminar de arrancar, buscar los médicos demo. Si existen, completar los bloques que falten en la ventana de mañana + 14 días.
- Que la primera visita no espere, y que si falla quede una advertencia en el log sin botar la app.
- e2e con `TZ=America/Santiago`.

## Decisiones (2026-12-26 y 2026-12-27)
- La renovación no se espera al arrancar, para que la primera visita no la pague. Sí se espera al cerrar la app (`onModuleDestroy`, que corre antes de que TypeORM cierre la conexión), para que los e2e no queden con escrituras después de `app.close()` (opción b). Si falla, deja un warning en el log y la app sigue.
- Interruptor `AGENDA_RENOVACION_ENABLED`: se apaga solo con el valor exacto `false`; sin definir queda encendido (producción). `test/e2e-env.ts` lo fija en `false`, para que los demás e2e no paguen la renovación en cada arranque; los tests de la 06 lo encienden con `fijarVariableEntorno`. Documentado en `.env.example`.
- La renovación solo busca los médicos demo por nombre y completa sus bloques. No crea médicos, usuarios ni reservas: el seed completo no sirve para renovar, porque duplicaría las reservas demo cada día.
- Refactor (sugerencia 1, aprobado): la generación de bloques y la renovación viven en `AgendaDemoService` (`src/seed/agenda-demo.service.ts`); los datos demo (especialidades, plantillas, 14 días, inicio de la agenda) en `src/seed/datos-demo.ts`. El seed usa `completarBloquesDemo`, así que hay una sola forma de armar las 09:00 en hora de Chile. Sin cambio de comportamiento: e2e 24 suites / 152 tests antes y después.
- Los e2e usan el "hoy" real. Si una corrida cruza la medianoche de Chile puede fallar una vez (anotado en el test).
- Caracterización del seed: la primera vez responde 1008 disponibles (672/336) en vez de 1004 (670/334). Se fija el número de hoy y el error va al backlog ("Conteo de disponibles del seed").
- Tests (`test/agenda-renovacion.e2e-spec.ts`, e2e contra MySQL, en este orden). Los rojos fallaron por la razón esperada; los que nacieron en verde se comprobaron con una mutación, revertida después:
  1. Con la agenda demo solo hasta mañana, al arrancar cada médico demo queda con 12 horarios por día en los 14 días desde mañana. Rojo: la agenda seguía llegando solo hasta pasado mañana.
  2. Con `AGENDA_RENOVACION_ENABLED=false` no se crea ningún horario. Rojo: se crearon 1008 cuando quedaban 76.
  3. Sin la variable definida (producción), la renovación queda encendida. Nace en verde; mutación `!== 'true'` lo hace fallar (13 horarios en vez de 168).
  4. Los horarios van de 09:00 a 16:30 hora de Chile. Nace en verde; mutación `setUTCHours` lo hace fallar (06:00).
  5. Arrancar dos veces no repite horarios. Nace en verde; quitar la revisión de existentes lo hace fallar (349 en vez de 168).
  6. Los reservados siguen reservados y no aparece otro horario a la misma hora. Nace en verde; dejar DISPONIBLE el bloque reutilizado lo hace fallar.
  7. Sin médicos demo no se crean médicos, usuarios ni horarios. Nace en verde; correr el seed completo cuando no hay demo lo hace fallar (6 médicos, 1 usuario, 1008 horarios).
  8. El seed responde los mismos números, la primera vez y repetido (caracterización). Mutación `DEMO_DAYS_AHEAD = 13` lo hace fallar.
- e2e completo en verde (24 suites, 152 tests). Unitarios de `src/seed`: solo fallan los 2 stubs de `nest g` de siempre.
- Sin test: el warning del log cuando la renovación falla.

## Fuera de alcance
- Reservas demo nuevas (backlog).
- Borrar los bloques pasados (unas 72 filas por día; no molesta en la demo).
- Regla única en la base (backlog).
- El refactor "una función común para el día".

---

## Historia (06b)
Como responsable de la demo, quiero que la agenda también se complete una vez al día mientras el servicio sigue despierto, para que no se acabe si la demo tiene visitas seguidas.

## Criterios de aceptación
- [x] Dado el servicio despierto desde hace días, cuando llega la hora diaria (madrugada de Chile), entonces se completan los horarios que faltan, igual que al arrancar.
- [x] Dado que la tarea diaria corre el mismo día en que el backend arrancó, cuando termina, entonces no hay horarios repetidos.
- [x] Dado que la renovación ya está corriendo (por el arranque o por la tarea diaria), cuando se pide otra vez, entonces no corre una segunda en paralelo (candado en memoria) y no aparecen horarios repetidos.

## Plan
- Una tarea diaria con zona `America/Santiago` que llama a la misma función de la 06a.
- Un candado en memoria: si ya hay una renovación en curso, la segunda llamada no arranca otra.
- Tests que llaman a la tarea directamente (sin esperar al reloj), más uno que pide dos renovaciones a la vez.

## Decisiones (2026-12-27)
- El interruptor `AGENDA_RENOVACION_ENABLED=false` apaga también la tarea diaria.
- La tarea (`renovar-agenda-demo`) corre a las **03:15 hora de Chile** (`@Cron('15 3 * * *', { timeZone: 'America/Santiago' })`), y no a medianoche: en Chile el cambio de horario es a las 00:00.
- Candado: si ya hay una renovación en curso, la segunda llamada devuelve **esa misma promesa**: no corre otra ni se salta sin más. Así el cierre (`onModuleDestroy`) puede esperarla. Al terminar, bien o mal, se suelta. Arranque y tarea comparten el mismo warning si la renovación falla.
- El interruptor se lee **una vez, al crear el servicio** (aprobado por Randy). Apareció al implementarlo: dos tests arrancan una app con `true` y luego otra con `false`, y como `process.env` es compartido, la primera empezaba a ver `false`. En producción la variable no cambia mientras corre la app. No se cambiaron los tests.
- Orden de los tests: el 3 (la tarea) se hizo antes que el 2 (cruzados), porque sin la tarea el 2 solo fallaba por compilación.
- Tests (`describe` "tarea diaria y candado" en `test/agenda-renovacion.e2e-spec.ts`). Los rojos fallaron por la razón esperada; los que nacieron en verde se comprobaron con una mutación, revertida después:
  1. Dos renovaciones pedidas a la vez comparten la misma promesa y no repiten horarios. Rojo: 323 horarios en vez de 168 (rojo estable en dos corridas).
  2. La tarea diaria completa los 14 días desde mañana con la app despierta. Rojo: la tarea no existía.
  3. Si la tarea llega mientras corre la renovación del arranque, no se repiten horarios. Nace en verde; sin candado falla (323).
  4. La tarea dos veces el mismo día no repite. Nace en verde; sin revisar los existentes falla (349).
  5. La tarea está programada a las 03:15 de Chile (leída de `SchedulerRegistry`). Rojo: no había tarea con ese nombre.
  6. Con el interruptor apagado, la tarea no crea nada. Rojo: creó 1008 cuando quedaban 76.
- Refactors, con e2e 24 suites / 158 tests antes y después: warning compartido entre el arranque y la tarea; el test de "arrancar dos veces" usa `esperarAgendaCompletaSinRepetidos`; el `describe` principal pasa a llamarse "historia 06".
- Sin test: el warning cuando la renovación falla.
- Code review de toda la historia 06 (2026-12-27), 3 hallazgos:
  1. **Arreglado.** El seed llamaba directo a `completarBloquesDemo` y se saltaba el candado: con el seed y la renovación a la vez se repetían horarios (test 7, rojo estable: 319 en vez de 168). Ahora el seed espera la renovación en curso (`esperarRenovacionEnCurso`, la misma espera que usa el cierre de la app). Queda sin cubrir el caso inverso: que la renovación empiece mientras el seed ya está completando bloques. La renovación del arranque no puede, porque corre antes de que la app acepte peticiones; solo podría pasar si alguien corre el seed a mano justo a las 03:15. Lo cubre el índice único del backlog.
  2. Al backlog ("Regla única contra bloques duplicados"), con el escenario del deploy de Render.
  3. Al backlog ("Médicos demo identificados solo por nombre"), obligatorio antes de usar datos reales.
- e2e completo en verde (24 suites, 159 tests).

## Fuera de alcance
- Job externo, pings para mantener el servicio despierto, ruta nueva.
- Un candado entre varias instancias (Render gratis corre una sola).

---

## Historia (06c)
Como responsable de la demo, quiero comprobar en Render que la agenda se renovó sola, para compartir el link con confianza.

## Criterios de aceptación
- [x] Dado que pasó al menos un día desde el último deploy y el servicio se durmió, cuando abro la demo en Vercel, entonces veo horarios hasta 14 días desde mañana, a las 09:00 de Chile, sin repetidos.

## Plan
- Desplegar, esperar un día (o a que se duerma), abrir la agenda y revisar el último día disponible y las horas. Revisar que el log de Render no tenga advertencias de la renovación.

## Verificación (2026-12-27 y 2026-12-28)
Los datos se revisaron con `scripts/diagnostico-agenda.py` (solo GET a `/medicos` y `/bloques-horarios`), que sale con 0 si todo está bien. Entre las dos fechas se recreó TiDB y se corrió el bootstrap con el código de la 06d.

- [x] **M1 · La renovación del arranque corrió** (2026-12-27, antes de recrear TiDB). El 10-01, que el bootstrap del 26-12 no cubría, apareció con 12 horarios por médico, de 09:00 a 16:30 de Chile.
- [x] **M2 · Sin repetidos y a la hora de Chile.** Primera vez (2026-12-27): falló, con 22 horarios por día, porque el bootstrap del 26-12 estaba corrido 3 horas (ver "Hallazgo de la 06c"). Repetida el mismo día, con la 06d, TiDB recreada y bootstrap nuevo: los 6 médicos con 168 horarios (14 días × 12, del 28-12 al 10-01), de 09:00 a 16:30, sin repetidos.
- [x] **M3 · Lo que ve un visitante.** Primera vez en Vercel (2026-12-27): encontró el problema de los horarios desde las 06:00. Después del arreglo se confirmó con los datos que usa la pantalla (M2 y M4): 8 presenciales desde las 09:00 y 4 de telemedicina desde las 15:00 por día. **Confirmada en pantalla el 2026-12-31** (Randy, en Vercel): al reservar una hora presencial se ven horarios de 9:00 a. m. a 3:00 p. m. Es lo esperado: la pantalla muestra inicio y término de las horas presenciales, y la última va de 14:30 a 15:00. El "16:30" del diagnóstico es el inicio de la última hora del día, que es de telemedicina (15:00 a 17:00) y se ve al reservar por Telemedicina.
- [x] **M4 · Pasó un día y el servicio se durmió** (2026-12-28, 22:32 de Chile, tras muchas horas dormido). Ventana del 29-12 al 11-01: los 6 médicos con 168 horarios, de 09:00 a 16:30, sin repetidos. El día nuevo es el **11-01-2027**: 12 horarios por médico (72 en total), con ids 30001–30072, aparte de los del bootstrap (1–1008), que llegaban hasta el 10-01. Siguen los 4 horarios RESERVADO.
- **M5 · Tarea diaria de las 03:15: no observable en Render gratis.** A esa hora el servicio normalmente duerme, y los datos no dicen si un día lo creó el arranque o la tarea. La cubren los tests de la 06b (hora programada, completar la agenda y no repetir).

Notas:
- El script muestra "NO seguidos: revisar" junto a los ids. Es normal desde la primera renovación: los días nuevos tienen ids aparte. No cuenta como problema.
- En M4 no se revisó el log de Render: el resultado se basa en los datos.

---

## Historia (06d)
Como responsable de la demo, quiero que los horarios demo queden a las 09:00 de Chile aunque el proceso corra en otra zona, y que el backend avise si no está en America/Santiago, para que no vuelva a pasar lo del bootstrap del 26-12 sin que nadie lo note.

## Criterios de aceptación
- [x] Dado un proceso con TZ=UTC, cuando se renueva la agenda o corre el seed, entonces los bloques quedan de 09:00 a 16:30 de Chile, desde el mañana de Chile y por 14 días.
- [x] Dado un proceso con TZ=UTC, cuando corre el seed, entonces igual crea sus 4 reservas demo.
- [x] Dado un proceso cuya zona no es America/Santiago, cuando arranca, entonces queda un warning en el log; con America/Santiago, no.

## Decisiones (2026-12-27)
- Funciones puras en `src/seed/hora-chile.ts`, con Intl y sin dependencias: `fechaHoraChile` (fecha y hora de Chile → instante), `fechaHoraChileDesde` (suma días de calendario, no 24 horas, para no correrse en los cambios de horario), `relojChile` (día y hora de Chile de un instante) e `inicioDeMananaEnChile`. La renovación (`completarBloquesDemo`), "mañana" (`obtenerInicioAgenda`) y la búsqueda de bloques de las reservas demo del seed las usan, en vez de `setHours`/`getHours`/`getDate`.
- El aviso va en `configurarApp`, junto a los de proxy y Swagger (logger "Zona horaria"). Solo en el log.
- **Hallazgo al implementar:** dentro de Jest, cambiar `process.env.TZ` no cambia la zona del proceso (cada archivo de test recibe una copia de `process.env`). Se comprobó con un test desechable: en Jest la hora no cambia; en Node puro, sí. Consecuencias:
  - El primer intento del test e2e en UTC pasó en verde sin cambiar el código. Se descartó sin commit.
  - El test "con TZ=UTC el seed crea sus 4 reservas" (5f6a29d) en realidad corría en Chile. Se movió, con aprobación, al archivo nuevo (67abd16).
  - El `TZ` de `test/e2e-env.ts` nunca tuvo efecto: se quitó y se corrigió la nota de la 05f en `docs/historias/05`.
- Opción A (aprobada): la zona se fija al lanzar Jest. `npm run test:e2e` = `TZ=America/Santiago` (todo menos el archivo UTC); `npm run test:e2e:utc` = `TZ=UTC` con `test/jest-e2e-utc.json`, que corre solo `test/hora-chile-utc.e2e-spec.ts`. Ese archivo falla en `beforeAll` si la zona del proceso no es UTC, para que no pueda pasar en verde sin probar nada.
- Tests, en este orden. Los rojos fallaron por la razón esperada; los que nacieron en verde se comprobaron con una mutación, revertida después:
  1. e2e UTC: el seed crea sus 4 reservas demo (caracterización). En UTC de verdad, la mutación `getHours() + 1` deja 1 reserva.
  2. Unitario: 10-01-2027 09:00 de Chile = 12:00Z. Rojo: la función no existía. Verde mínimo con desfase fijo de 3 horas.
  3. Unitario: 10-06-2027 09:00 de Chile = 13:00Z (invierno). Rojo: el desfase fijo daba 12:00Z. Verde con Intl.
  4. Unitario: día del cambio de horario (05-09-2027) 09:00 = 12:00Z. Nace en verde; el desfase del día anterior lo hace fallar (13:00Z).
  5. Unitario: mañana en Chile desde 2026-12-26T02:30Z (25-12, 23:30 en Chile) = 2026-12-26T03:00Z. Rojo: la función no existía.
  6. e2e UTC: la renovación deja 12 por día de 09:00 a 16:30 de Chile, en los 14 días desde el mañana de Chile. Rojo real: 06:00–13:30, lo mismo que se vio en producción.
  7. El test 1 sigue en verde tras el cambio (el seed busca sus bloques con la hora de Chile).
  8. e2e UTC: al arrancar hay un aviso que nombra America/Santiago. Rojo: no había aviso. Con America/Santiago no hay aviso (`test/zona-horaria-aviso.e2e-spec.ts`, en la suite normal). Nace en verde; avisar siempre lo hace fallar.
- Los unitarios de `hora-chile` pasan con la zona del proceso en Chile y en UTC.
- Fuera de alcance: agenda, médicos, especialidades y pastillero siguen usando la hora local (backlog "una función común para el día"). El aviso cubre ese riesgo.
- Pendiente (06c): recrear TiDB + bootstrap con este código y repetir la verificación con datos (rutas públicas, totales y horas en UTC).
