# 05 · Desplegar la demo gratis (Vercel + Render + TiDB)

> Estado: **✅ terminada** (2026-12-26). Aprobada el 2026-12-23. Orden 05a → 05b → 05c → PR a `main` → 05d → 05e. **Actualizado el 2026-12-23**, tras probar la demo publicada: 05d → 05f → 05g → 05h → recrear TiDB + bootstrap → 05e → compartir el link.
> Decisiones (2026-12-23): se sigue en la rama `fix/demo-segura`, y antes de la 05d se hace un PR a `main` con squash merge. El auto-deploy de `main` queda apagado hasta terminar la 05e. Los proyectos de Vercel y Render ya existen (del deploy viejo con Railway): se reutilizan y solo se cambian sus variables. La base es TiDB Cloud Starter, que parte vacía y exige SSL. Render corre con `TZ=America/Santiago`, puesto antes del bootstrap. Se aceptan las dos sugerencias: extraer la configuración de TypeORM a una función que se pueda probar, y una sección "Despliegue" en el README.
> Contexto: los "Pendientes para la historia 05" de `docs/historias/04-seguridad-demo.md` (04b, 04d, 04e, 04g) y `docs/auditoria.md` (§5 riesgos del despliegue; pendiente del e2e de `POST /seed/bootstrap`; verificación sin Swagger).

## División

Tiene más de 3 criterios, así que se divide en cinco partes. Primero las que llevan tests (código) y después las de los paneles:

- **05a · Conexión a la base con SSL** (código + test unitario; ✅ terminada el 2026-12-23).
- **05b · Mensaje del 429 en español** (✅ ya resuelta en la 04b; solo queda la verificación a mano en la 05e).
- **05c · e2e de `POST /seed/bootstrap`** (solo test; ✅ terminada el 2026-12-23).
- **05d · Publicar en Vercel + Render + TiDB** (pasos a mano en los paneles; ✅ terminada el 2026-12-23).
- **05e · Verificación a mano en producción** (checklist; ✅ terminada el 2026-12-26).
- **05f · Fechas guardadas en UTC** (código + tests; agregada el 2026-12-23 al probar la demo publicada; ✅ terminada el 2026-12-23; verificada en producción el 2026-12-26).
- **05g · Nombres de archivo con tildes** (código + e2e; agregada el 2026-12-23; ✅ terminada el 2026-12-23; verificada en producción el 2026-12-26).
- **05h · Recepción y admin no ven el formulario de reserva de telemedicina** (frontend + e2e del 403; agregada el 2026-12-23; ✅ terminada el 2026-12-23; verificada en producción el 2026-12-26).

Datos del código que cambian el plan:
- TypeORM no configura `ssl` (`src/app.module.ts`), y TiDB Cloud Starter lo exige.
- El 429 del login ya responde en español desde la 04b: "Demasiados intentos de inicio de sesión. Espera un minuto y vuelve a intentarlo." (`errorMessage` en `src/autenticacion/autenticacion.module.ts`), y lo revisa `test/login-limite-intentos.e2e-spec.ts`. El frontend muestra el `message` del backend (`frontend/src/services/auth.service.ts`). *(Corregido el 2026-12-23: al aprobar la historia se escribió que llegaba en inglés, sin revisar el código.)*
- El seed crea los bloques demo desde mañana y por 14 días, contados desde el día en que corre (`DEMO_DAYS_AHEAD`). La agenda del frontend busca bloques de hoy a 7 días. Pasados los 14 días, la demo se queda sin horarios.
- El seed y el pastillero usan la hora local del servidor (`setHours`). Render corre en UTC: sin `TZ`, el bloque de las 09:00 se vería a las 06:00 en Chile, y una dosis de las 00:30 a las 21:30.

## Backlog (para el tracker)
- 05a. Como responsable de la demo, quiero que el backend se conecte a la base con SSL cuando lo pido, para poder usar TiDB Cloud Starter, que exige conexión cifrada.
- 05b. Como usuario que se equivoca al iniciar sesión, quiero un mensaje claro en español cuando hago demasiados intentos, para saber que debo esperar un minuto. ✅ Ya resuelta en la 04b (commit `15bfdf8`); no va al tracker.
- 05c. Como responsable de la demo, quiero que `POST /seed/bootstrap` esté cubierto por un test, para confiar en él antes de usarlo sobre la base vacía de TiDB.
- 05d. Como responsable de la demo, quiero publicar frontend, backend y base en los planes gratis, para mostrar la demo con un link.
- 05e. Como responsable de la demo, quiero verificar en producción los pendientes de la 04, para cerrar lo que en local no se puede probar.
- 05f. Como usuario de MediAlert, quiero que las fechas de creación (archivos subidos, reservas, auditoría) muestren la hora real de Chile, para no ver cosas "subidas mañana".
- 05g. Como paciente, quiero que mis archivos conserven su nombre aunque tenga tildes o caracteres especiales, para reconocerlos en la lista y al descargarlos.
- 05h. Como recepción o admin, quiero no ver un formulario de reserva de telemedicina que no puedo usar, para no recibir errores confusos.
- **Recepción reserva telemedicina por un paciente** (opción B de la 05h; historia aparte, sin número). Como recepción, quiero reservar una atención de telemedicina a nombre de un paciente, para atender a quien llama por teléfono. Necesita elegir el paciente, un DTO nuevo y revisar permisos.
- **Roles: qué puede hacer cada rol** (historia aparte, sin número; anotada el 2026-12-23, tras la 05h). Como responsable de la clínica, quiero definir qué puede hacer cada rol (paciente, recepción, admin, médico) en reservas, telemedicina y archivos, para que la API y las pantallas digan lo mismo. Incluye decidir la opción B de arriba.
- **Tests de frontend con Vitest** (historia aparte, sin número). Como desarrollador, quiero tests de frontend (Vitest + Testing Library), para cubrir con TDD comportamientos de pantalla como el de la 05h. Hay que aprobar la instalación de las dependencias.
- **Refactor: una función común para "el día"** (historia aparte, sin número; anotado el 2026-12-23, tras la 05f). Como desarrollador, quiero una sola función que arme el inicio y el fin de un día con la hora de Chile, para no repetir la misma lógica. Hoy está en 4 lugares: `agenda.service.ts`, `medicos.service.ts`, `especialidades.service.ts` (por día y fechas disponibles) y `seed.service.ts`. Es un refactor con los e2e en verde, sin cambiar comportamiento.
- **06** (antes de compartir el link). Como responsable de la demo, quiero que la agenda demo se renueve sola, para que quien abra el link siempre vea horarios disponibles sin que yo tenga que repetir el seed.
- **Bug del pastillero** (historia aparte, sin número todavía). Como paciente, quiero que el "próximo recordatorio" nunca muestre una hora que ya pasó, para confiar en el aviso. Lo que se vio (2026-12-23): un medicamento que parte a las 00:30, cada 1 hora y con aviso 55 minutos antes, muestra "próximo recordatorio 23:35 del día anterior". `calcularProximoRecordatorio` le resta los minutos a la próxima dosis sin revisar si esa hora ya pasó, y el cron solo mira 5 minutos hacia atrás, así que ese aviso nunca sale. Lo correcto sería mostrar el siguiente recordatorio futuro. Relacionado: hoy se permite avisar con más anticipación que la frecuencia (el DTO solo tiene `@Min(0)`).

---

## Historia (05a)
Como responsable de la demo, quiero que el backend se conecte a la base con SSL cuando lo pido, para poder usar TiDB Cloud Starter, que exige conexión cifrada.

## Criterios de aceptación
- [x] Dado `DB_SSL=true`, cuando el backend arma la conexión, entonces la conexión pide SSL y rechaza certificados no válidos.
- [x] Dado que `DB_SSL` no es `true` (local con Docker, e2e), cuando el backend arranca, entonces se conecta sin SSL, igual que hoy.

## Plan
- Sacar la configuración de TypeORM a una función pequeña que se pueda probar sin base de datos.
- Si `DB_SSL=true`, agregar SSL con verificación de certificado (TLS 1.2 o más). Si no, nada cambia.
- Documentar `DB_SSL` en `.env.example` (sin valores reales).
- Un test unitario con los dos casos. El e2e actual confirma que en local todo sigue igual.

## Decisiones (2026-12-23)
- La configuración vive en `crearOpcionesBaseDatos(cfg)` (`src/opciones-base-datos.ts`); `app.module.ts` solo la usa como `useFactory`.
- SSL se enciende solo con `DB_SSL` exactamente igual a `true`, como `SWAGGER_ENABLED`. Con SSL: `{ minVersion: 'TLSv1.2', rejectUnauthorized: true }`, sin certificado propio: Node ya confía en las autoridades públicas que usa TiDB (se confirma a mano en la 05d).
- `test/e2e-env.ts` fija `DB_SSL: 'false'`, para que un `.env` local con `true` no rompa los e2e contra el MySQL de Docker.
- Tests aprobados (`src/opciones-base-datos.spec.ts`, unitarios, sin MySQL):
  1. Sin `DB_SSL`, arma la conexión como hoy y sin `ssl`.
  2. Con `DB_SSL=true`, pide SSL y rechaza certificados no válidos.
  3. Con `DB_SSL` distinto de `'true'` (`TRUE`, `1`), no usa `ssl` (agregado a los criterios originales). Nace en verde y se comprueba con una mutación (`!!DB_SSL` lo hace fallar).
- El e2e completo sigue en verde (19 suites, 136 tests): en local se conecta sin SSL.
- Verificación manual: M1, en la 05d, el backend en Render se conecta a TiDB con `DB_SSL=true` (log sin errores de conexión; login y bootstrap funcionan).

## Fuera de alcance
- Migraciones (sigue `synchronize: true`), backups de TiDB y el `src/.env.example` viejo.

---

## Historia (05b)
Como usuario que se equivoca al iniciar sesión, quiero un mensaje claro en español cuando hago demasiados intentos, para saber que debo esperar un minuto.

## Plan
- El 6.º login en un minuto responde 429 con un mensaje en español. El frontend ya lo muestra.
- Un e2e que revisa el status y el mensaje. No se toca la lógica del límite (5 por minuto por IP).

## Decisiones (2026-12-23)
- ✅ **Ya estaba resuelta en la 04b** (commit `15bfdf8`, 2026-12-19): `ThrottlerModule.forRoot` define `errorMessage` en español, y `test/login-limite-intentos.e2e-spec.ts` ("tras 5 intentos en un minuto, el sexto responde 429 con un mensaje claro…") revisa el 429 y el mensaje exacto. Se cierra sin código ni tests nuevos: un test más duplicaría ese y nacería en verde.
- Queda la verificación a mano en producción, en el checklist de la 05e: el mensaje del 429 se ve bien en la pantalla de login.

---

## Historia (05c)
Como responsable de la demo, quiero que `POST /seed/bootstrap` esté cubierto por un test, para confiar en él antes de usarlo sobre la base vacía de TiDB.

## Plan
- Un e2e con dos casos: con `SEED_BOOTSTRAP_ENABLED` distinto de `true` responde 403; con `true` responde 201 y crea los usuarios según las contraseñas configuradas.

## Criterios de aceptación
- [x] Dado `SEED_BOOTSTRAP_ENABLED` distinto de `true`, cuando alguien llama a `POST /seed/bootstrap`, entonces responde 403.
- [x] Dado `SEED_BOOTSTRAP_ENABLED=true`, cuando alguien sin sesión llama a `POST /seed/bootstrap`, entonces responde 201 y crea los usuarios según las contraseñas configuradas.

## Decisiones (2026-12-23)
- El caso "sin la variable → 403" ya lo cubría `test/rutas-protegidas-por-defecto.e2e-spec.ts` (líneas 141 y 154); no se duplica. *(Al revisar la 05b se dijo que no había ningún e2e de esta ruta: era falso.)*
- Tests aprobados (`test/seed-bootstrap.e2e-spec.ts`). Los dos nacen en verde, porque el código ya existía, y se comprueban con una mutación:
  1. Con `SEED_BOOTSTRAP_ENABLED=true`, sin sesión, responde 201 y `admin@` y `recepcion@` entran con las contraseñas configuradas. Mutación: el bootstrap responde `{}` sin ejecutar el seed → el login de `admin@` da 401.
  2. Con `SEED_BOOTSTRAP_ENABLED=TRUE`, responde 403 y no crea `admin@`. Mutación: comparar sin mayúsculas (`toLowerCase()`) → responde 201.
- Cada caso parte sin personal y lo borra al terminar, como los otros e2e del seed (la base del e2e es compartida).
- El e2e completo queda en verde (20 suites, 138 tests).

---

## Antes de la 05d: PR a `main`
- [x] **Primero**, apagar el auto-deploy en los dos paneles, porque los proyectos viejos despliegan `main` solos:
  - Render → Settings → Auto-Deploy: **Off**.
  - Vercel → Settings → Git → Ignored Build Step: "Don't build anything" (o el equivalente que ofrezca el panel).
- [x] PR de `fix/demo-segura` a `main` con squash merge (lo hace Randy). *(PR #2, `b520a57`.)*

## Historia (05d)
Como responsable de la demo, quiero publicar frontend, backend y base en los planes gratis, para mostrar la demo con un link.

## Pasos en los paneles (los hace Randy)
- **TiDB Cloud**: crear un cluster Starter en la misma región que Render, crear la base `medialert` y copiar host, puerto (4000), usuario y contraseña.
- **Render (proyecto existente)**: revisar que siga en plan Free, con build `npm ci && npm run build` y start `npm run start:prod`.
- **Render, variables**: cambiar `DB_*` por las de TiDB y agregar `DB_SSL=true`. Poner un `JWT_SECRETO` nuevo, `SEED_ADMIN_CONTRASENA`, `SEED_RECEPCION_CONTRASENA`, `CORS_ORIGINS` = URL de Vercel y **`TZ=America/Santiago`** (antes del bootstrap: TiDB parte vacía, así que no hay datos que se corran de hora). Borrar las variables que sobren del deploy viejo (Railway). Sin `SWAGGER_ENABLED`. `TRUST_PROXY_SALTOS` se deja para la 05e.
- **Deploy manual** en Render (el auto-deploy está apagado).
- **Bootstrap**: `SEED_BOOTSTRAP_ENABLED=true` → `POST /seed/bootstrap` → volver a `false` y redeploy.
- **Vercel (proyecto existente)**: revisar que el root sea `frontend/`, cambiar `VITE_API_URL` por la URL de Render y desplegar a mano. Si cambia la URL de Render, hay que volver a desplegar.
- **README**: agregar una sección "Despliegue" con estos pasos, para poder repetirlos.

## Resultado (2026-12-23)
- TiDB: cluster Starter en Oregon (us-west-2), base `medialert`. La red tiene hoy una regla `Allow_all` (se cierra en la 05e).
- Render: deploy de `b520a57` con build `npm ci --include=dev && npm run build`, `NODE_VERSION=26` y las variables de este documento. Se borró `BACKEND_PUBLIC_URL` (solo agrega la URL propia a CORS, y en Render ya lo hace `RENDER_EXTERNAL_URL`).
- Bootstrap: 201 sin avisos (3 usuarios, 1008 bloques, 4 reservas demo) y después cerrado (403).
- Vercel: desplegado con `VITE_API_URL` = URL de Render. Login de paciente, admin y recepción OK; el 6.º intento muestra el 429 en español.
- Al probar aparecieron tres errores, que pasan a la 05f, la 05g y la 05h.

---

## Historia (05f)
Como usuario de MediAlert, quiero que las fechas de creación (archivos subidos, reservas, auditoría) muestren la hora real de Chile, para no ver cosas "subidas mañana".

Lo que se vio (2026-12-23): un archivo subido el 23-12 a las ~21:42 (Chile) aparece "subido el 24-12-2026, 12:42 a.m." (3 horas de más).

Causa: las columnas `@CreateDateColumn`/`@UpdateDateColumn` tienen `DEFAULT CURRENT_TIMESTAMP(6)`, así que la fecha la pone la base, que trabaja en UTC (TiDB, y también el MySQL de Docker). TypeORM lee las fechas con la zona `local` por defecto, y con `TZ=America/Santiago` toma ese valor UTC como si fuera hora de Chile. Las fechas que escribe el backend (bloques, dosis) se guardan y se leen en hora de Chile, y por eso esas salen bien. El error ya existía en local (reservas de ~01:49 guardadas como 04:49).

Afecta: `mis_archivos.fecha_subida`, `reservas.creado_en`, `registro_auditoria.creado_en`, `usuarios`/`pacientes`/`centros_medicos.creado_en`, `pastillero.creado_en`/`actualizado_en` y `recordatorios_medicamento.generado_en` (3 horas de más en verano, 4 en invierno). No afecta a `bloques.inicio`/`fin`, ni a las fechas de dosis y recordatorio, ni a `fecha_inicio`/`hora_inicio` del pastillero.

Plan propuesto: guardar todo en UTC con `timezone: 'Z'` en `crearOpcionesBaseDatos`; `TZ=America/Santiago` sigue sirviendo para los cálculos. Los datos que ya están en TiDB se recrean (son de prueba).

## Criterios de aceptación
- [x] Dado un archivo recién subido, cuando el paciente ve sus archivos, entonces la fecha de subida es la de ahora (no 3 horas después).
- [x] Dado un bloque creado a una hora de Chile, cuando se lista o se agrupa por día, entonces se ve con la misma hora y el mismo día que hoy.

## Decisiones (2026-12-23)
- `crearOpcionesBaseDatos` agrega `timezone: 'Z'`: TypeORM escribe y lee todas las fechas en UTC, igual que los `DEFAULT CURRENT_TIMESTAMP` de la base. Se actualizó lo que espera el test unitario "sin DB_SSL, arma la conexión como hoy y sin ssl" (aprobado por Randy: "como hoy" ahora incluye UTC).
- ~~`test/e2e-env.ts` fija `TZ: 'America/Santiago'`, como Render, para que el error se vea aunque la máquina esté en UTC.~~ **Corregido el 2026-12-27 (historia 06d): esto nunca tuvo efecto.** Jest le da a cada archivo de test una copia de `process.env`, y cambiar `TZ` en esa copia no cambia la zona del proceso; Node solo cambia de zona si se toca el `process.env` real. Los e2e de la 05f pasaban porque la máquina de desarrollo ya está en hora de Chile; en una máquina en UTC no habrían reproducido nada. Ahora la zona se fija al lanzar Jest: `npm run test:e2e` con `TZ=America/Santiago` y `npm run test:e2e:utc` con `TZ=UTC` (ver `docs/historias/06-agenda-se-renueva.md`, 06d).
- Al revisar el plan aparecieron dos consultas que el cambio rompía (solo de la API; el frontend no las usa). Se incluyeron, con un test de caracterización cada una:
  - `GET /bloques-horarios`: `desde` y `hasta` llegaban como texto directo a la consulta; ahora se convierten a `Date` (hora de Chile) antes de consultar.
  - `GET /especialidades/:id/fechas-disponibles`: agrupaba con `DATE(bloque.inicio)` en la base (UTC); ahora calcula el día en el backend con la hora de Chile. La respuesta mantiene el mismo formato (el día a medianoche de Chile).
- Tests (`test/fechas-utc.e2e-spec.ts` y `src/opciones-base-datos.spec.ts`), en este orden:
  1. `GET /bloques-horarios` con `hasta` = el fin de un bloque creado a las 09:00 de Chile incluye ese bloque. Caracterización: nace en verde; mutación `fin < hasta` lo hace fallar. Con `timezone: 'Z'` pasó a rojo y lo arregló la conversión a `Date`.
  2. `GET /especialidades/:id/fechas-disponibles` muestra el día correcto para un bloque a las 22:00 de Chile. Caracterización: nace en verde; mutación `DATE(DATE_ADD(inicio, INTERVAL 3 HOUR))` lo hace fallar. Con `timezone: 'Z'` pasó a rojo (mostraba el día 21) y lo arregló el cálculo en el backend.
  3. Al subir un archivo, `GET /mis-archivos/mis` muestra una fecha de subida igual a la de ahora (±2 minutos). Rojo con 180 minutos de diferencia; verde con `timezone: 'Z'`.
  4. Unitario: la conexión usa UTC (`timezone 'Z'`).
- e2e completo en verde (21 suites, 141 tests). Unitarios: solo fallan los 18 tests de los stubs de `nest g` de siempre.
- Verificación a mano, después de recrear TiDB y desplegar: M1, subir un archivo en Vercel y ver la hora de ahora; M2, "Mis reservas" y la auditoría muestran la hora real; M3, los bloques demo se siguen viendo a las 09:00.

---

## Historia (05g)
Como paciente, quiero que mis archivos conserven su nombre aunque tenga tildes o caracteres especiales, para reconocerlos en la lista y al descargarlos.

Lo que se vio (2026-12-23): el nombre de una captura de pantalla de macOS muestra "â€¯" en vez de un espacio.

Causa: multer 2.0.2 usa busboy, que lee el nombre del archivo como latin1, y multer no deja cambiarlo. El espacio angosto (U+202F, que macOS pone antes de "a. m."/"p. m." en las capturas) son 3 bytes en UTF-8, y leídos como latin1 se vuelven "â€¯". Lo mismo pasa con las tildes ("médico" → "mÃ©dico"), y el nombre también sale mal al descargar.

Plan propuesto: al recibir el archivo, convertir el nombre con `Buffer.from(originalname, 'latin1').toString('utf8')`, con un e2e que suba un nombre con tildes y U+202F. Los archivos ya subidos con el nombre roto no se corrigen: se borran y se vuelven a subir.

## Criterios de aceptación
- [x] Dado un archivo con tildes y U+202F en el nombre, cuando el paciente lo sube, entonces la lista muestra el nombre tal cual.
- [x] Dado ese archivo, cuando se descarga, entonces `Content-Disposition` trae el nombre correcto (el frontend lo decodifica).

## Decisiones (2026-12-23)
- La conversión va en `MisArchivosService.subir` (`src/mis-archivos/mis-archivos.service.ts`), al guardar `nombreOriginal`. La descarga no se tocó: ya usaba `nombreOriginal`.
- Supone que el cliente manda el nombre en UTF-8 dentro de `filename="…"`, como hacen los navegadores. Un cliente que use `filename*=` (RFC 5987) llegaría bien decodificado y la conversión lo estropearía; hoy no hay ninguno.
- Tests aprobados (`test/archivos-nombre-utf8.e2e-spec.ts`). Los dos nacen en rojo, con el mismo "mÃ©dico" de producción, así que no hace falta mutación:
  1. Al subir `informe médico 9.42 p. m..pdf` (con U+202F), `GET /mis-archivos/mis` muestra el nombre tal cual.
  2. Al descargarlo, `Content-Disposition` trae `informe%20m%C3%A9dico%209.42%E2%80%AFp.%20m..pdf`.
- e2e completo en verde (22 suites, 143 tests). Unitarios: solo fallan los 18 de los stubs de `nest g`.
- Encontrado de paso: `mis-archivos.service.ts:40` ya tenía un error de formato de Prettier (la firma de `subir` en una línea). No se mezcla con este cambio; queda para un commit de estilo aparte.
- Verificación a mano, después de desplegar: M1, subir en Vercel una captura de pantalla de macOS y un archivo con tildes; el nombre se ve bien en la lista y al descargar.

---

## Historia (05h)
Como recepción o admin, quiero no ver un formulario de reserva de telemedicina que no puedo usar, para no recibir errores confusos.

Lo que se vio (2026-12-23): como recepción, al agendar telemedicina sale "El motivo debe tener al menos 3 caracteres", aunque se escriban más de 3.

Causa probable (por lectura del código; al anotarla, Randy respondió "Confirmo" sin detallar el mensaje de la nueva prueba): ese mensaje lo pone el frontend (`TelemedicinaAgendaPage.tsx`) y no se borra al escribir, así que puede quedar en pantalla uno viejo. Detrás hay un problema real: `POST /telemedicina/reservar` solo acepta a `PACIENTE`, así que recepción recibiría 403. La agenda presencial ya esconde el formulario a recepción y admin (`isInstitutionalView`); la de telemedicina no.

Plan (opción A, decidida el 2026-12-23):
- La agenda de telemedicina esconde el formulario de reserva a recepción y admin, como la presencial.
- El error del formulario se borra al escribir.
- Un e2e que deja fijo que recepción recibe 403 en `POST /telemedicina/reservar`.
- Sin Vitest (no se instala ahora): la parte de pantalla es verificación a mano.

## Fuera de alcance
- Opción B: que recepción reserve por un paciente (historia aparte en el backlog).
- Qué puede hacer cada rol: se define en la historia de roles del backlog.

## Criterios de aceptación
- [x] Dado un usuario de recepción o admin, cuando abre la agenda de telemedicina, entonces ve los horarios pero no el formulario de reserva (como en la agenda presencial). *(Verificación a mano.)*
- [x] Dado un error en el formulario, cuando el paciente escribe en el motivo, entonces el error se borra. *(Verificación a mano.)*
- [x] Dado un token de recepción, cuando llama a `POST /telemedicina/reservar` con un motivo válido, entonces recibe 403 y no se crea la reserva. *(e2e.)*

## Decisiones (2026-12-23)
- La prueba de Randy (2026-12-23): escribiendo primero el motivo, recepción tampoco puede reservar (no anotó el mensaje). Coincide con el 403 del backend.
- Versión mínima (opción A). En `TelemedicinaAgendaPage.tsx`: `isInstitutionalView` (recepción o admin) esconde el formulario, igual que `AgendaPage`, y el `onChange` del motivo borra el error.
- e2e `test/telemedicina-reservar-roles.e2e-spec.ts`: "como RECEPCION, reservar telemedicina con un motivo válido responde 403 y no crea la reserva". Nace en verde, porque el backend ya lo cumplía. Hay **dos capas** que responden 403: `@Roles(PACIENTE)` en el controlador y `buscarPacienteAutenticado` en `reservas.service.ts`. Abrir solo una no hace fallar el test (la otra sigue respondiendo 403). Abriendo las dos, falla (404 en vez de 403). El test deja fijo el comportamiento, no qué capa lo da.
- Sin Vitest: la parte de pantalla es verificación a mano.
- e2e completo en verde (23 suites, 144 tests). Frontend: `tsc -b`, eslint y `vite build` sin errores.
- Verificación a mano, después de desplegar: M1, como recepción y como admin, la agenda de telemedicina muestra los horarios sin el formulario; M2, como paciente, provocar el error "El motivo debe tener al menos 3 caracteres" y comprobar que se borra al escribir; M3, como paciente, reservar telemedicina sigue funcionando.

---

## Antes de la 05e: recrear TiDB + bootstrap
- [x] Con la 05f, la 05g y la 05h desplegadas: recrear la base en TiDB (`DROP DATABASE medialert; CREATE DATABASE medialert;`), redeploy en Render para que se creen las tablas, y repetir el bootstrap (encender `SEED_BOOTSTRAP_ENABLED`, llamar, apagar y comprobar el 403). *(2026-12-26: PR #3 unido (`abd9e54`); TiDB recreada; deploy de `abd9e54` en Render y en Vercel; bootstrap 201 y después 403.)*

---

## Historia (05e)
Como responsable de la demo, quiero verificar en producción los pendientes de la 04, para cerrar lo que en local no se puede probar.

## Checklist (a mano)
- [x] 05a-M1: el backend en Render se conecta a TiDB con `DB_SSL=true` (log sin errores de conexión). *(2026-12-23: el backend creó las tablas en TiDB. El primer intento falló con "insecure transport" porque las variables nuevas aún no estaban guardadas; al guardarlas, conectó.)*
- [x] Logs de Render: `bcrypt` compiló en la instalación limpia; login y seed funcionan. *(2026-12-23: deploy de `b520a57` con "Clear build cache", sin errores de bcrypt; el login de admin@ y de paciente@ responde 201.)*
- [x] `/api` responde 404 (Swagger apagado). *(2026-12-23: "Not Found".)*
- [x] M3: login, reservas y archivos con helmet (Vercel + Render). *(2026-12-23 y 2026-12-26: login de paciente, admin y recepción OK; subir archivos y ver la agenda funcionan. La descarga y una reserva nueva no se anotaron por separado.)*
- [x] El mensaje del 429 se ve bien en la pantalla de login. *(2026-12-23: en Vercel, el 6.º intento muestra el mensaje en español.)*
- [x] `TRUST_PROXY_SALTOS`: probar con 1 y, desde dos redes (wifi y datos del celular), comprobar que una no bloquea a la otra. El aviso de la 04g desaparece del log. *(2026-12-26: `TRUST_PROXY_SALTOS=1` en Render, probado desde dos redes.)*
- [x] `POST /seed/bootstrap` responde 403 después del bootstrap. *(2026-12-23: el bootstrap respondió 201 sin avisos (3 usuarios, 1008 bloques, 4 reservas demo); con `SEED_BOOTSTRAP_ENABLED=false` responde 403.)*
- [x] Hora de Chile: un bloque demo se ve a las 09:00, y una dosis de las 00:30 se ve a las 00:30. *(2026-12-23: el log de Render muestra la hora de Chile. 2026-12-26, con UTC (05f): los bloques se ven a las 09:00 en el navegador y la hora de subida de un archivo es la real. La dosis de las 00:30 no se probó: queda para la historia del pastillero.)*
- **Operación (se repite, no se marca)** — antes de mostrar la demo: `POST /seed/base` como ADMIN. Los horarios demo vencen a los 14 días del último seed (el último fue el bootstrap del 2026-12-26). Hasta la historia 06, hay que repetirlo.
- [x] Cerrar la red de TiDB: hoy hay una regla `Allow_all` (0.0.0.0/0). Reemplazarla por los rangos de IP de salida de Render en Oregon (Render → servicio → Connect → Outbound) y comprobar que el backend sigue conectado. *(2026-12-26: reglas `render_1` 74.220.48.0–74.220.48.255 y `render_2` 74.220.56.0–74.220.56.255, sin `Allow_all`; el login sigue funcionando. Ojo: con la red cerrada, el SQL Editor de TiDB falló con "createSession failed"; parece un problema de su consola, no del backend.)*
- [x] Al terminar: volver a encender el auto-deploy en Render y Vercel. *(2026-12-26: encendido en los dos.)*

## Resultado (2026-12-26)
- Verificado en producción, después de unir el PR #3 y recrear TiDB:
  - 05f: la hora de subida de un archivo es la real y los bloques demo se ven a las 09:00.
  - 05g: un nombre con tildes se ve bien.
  - 05h: recepción ve los horarios de telemedicina sin el formulario.
- No se anotaron por separado (quedan como verificación suelta, no bloquean): 05f-M2 ("Mis reservas" y la auditoría), 05g al descargar y la captura de macOS, 05h-M2/M3 (como paciente, el error se borra y la reserva de telemedicina funciona), y la dosis de las 00:30.
- Siguiente paso: compartir el link (antes, `POST /seed/base` si pasaron 14 días).

Anotado para una historia futura (2026-12-23): revisar las 47 vulnerabilidades que reporta `npm audit` en el build de Render.

---

## Fuera de alcance de toda la 05
- Archivos en el disco efímero de Render (se pierden en cada deploy) y S3 real: Fase 4 de la auditoría.
- El cron del pastillero no corre mientras Render duerme. Cold starts de 30 a 50 s.
- WhatsApp real (Twilio/Meta): hoy el proveedor `mock` solo escribe en el log.
- Que la agenda demo se renueve sola (historia 06) y el bug del pastillero (historia aparte).
- Bloqueo de cuenta, dominio propio y quitar los orígenes localhost de CORS.
