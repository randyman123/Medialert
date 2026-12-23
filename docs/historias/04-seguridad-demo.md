# 04 · Seguridad mínima para publicar la demo

> Estado: **aprobada** (2026-12-18). Orden 04a → 04b → 04c → 04d → 04e → 04f, separadas. El 2026-12-22, tras el code review de la 04, se agregan la 04g y la 04h.
> Decisiones (2026-12-18): solo el PACIENTE demo tiene una contraseña visible; ADMIN y RECEPCION usan una contraseña secreta que viene de la configuración. La pantalla de login deja de mostrar admin@ y 123456. No se actualizan usuarios existentes: la base de Railway ya no existe y la nueva, en TiDB, parte vacía. Swagger se enciende con `SWAGGER_ENABLED=true` y está apagado por defecto. Límite de login: 5 intentos por minuto por IP, sin que fallen los otros e2e que hacen login. Hay que preguntar antes de instalar cada dependencia (`@nestjs/throttler`, `helmet`). La 04d va antes que la 04e, y la 04f usa `ParseIntPipe`.
> Contexto: `docs/auditoria.md`, §2 "Secretos", "Autorización" (contraseñas demo, `linkTelemedicina`, login sin rate limiting), "Validación de DTOs" (`agenda`), "CORS / HTTP" (helmet, Swagger) y mejoras 2, 4 y 5 (§6).

## División

La historia original junta seis arreglos de zonas distintas. Se divide en seis historias pequeñas, ordenadas por riesgo y cada una con su propio e2e:

- **04a · Usuarios demo sin contraseña conocida** (🟠 alto).
- **04b · Límite de intentos en el login** (🟡 medio).
- **04c · El paciente no elige el link de telemedicina** (🟡 medio).
- **04d · Swagger apagado por defecto** (🟡 medio-bajo).
- **04e · Cabeceras de seguridad (helmet)** (🟢 bajo).
- **04f · Validar `medicoId` en la agenda** (🟢 bajo).
- **04g · Aviso si falta `TRUST_PROXY_SALTOS` en Render** (🟠 alto en producción; agregada el 2026-12-22, hallazgo 1 del code review).
- **04h · Aviso cuando el seed recorta la contraseña del personal** (🟢 bajo; agregada el 2026-12-22, hallazgo 8 del code review).

Datos del código que cambian el plan:
- El seed solo crea un usuario si no existe todavía.
- La pantalla de login muestra en público `admin@` y `paciente@` con `123456`.
- El frontend no envía `linkTelemedicina`.
- Swagger se configura en `main.ts`, fuera de la configuración que comparten los e2e.
- No se usa `NODE_ENV` en ningún lugar del código.
- `helmet` y `@nestjs/throttler` no están instalados.

---

## Historia (04a)
Como responsable de la demo publicada, quiero que las cuentas de ADMIN y RECEPCION no tengan una contraseña escrita en el código ni en la pantalla de login, para que nadie pueda entrar como personal con una clave que está en GitHub.

## Criterios de aceptación
- [x] Dado que no hay contraseñas de ADMIN y RECEPCION configuradas, cuando ejecuto el seed, entonces no se crean esos dos usuarios y la respuesta explica por qué.
- [x] Dado que configuré las contraseñas de ADMIN y RECEPCION, cuando ejecuto el seed, entonces `admin@medialert.cl` recibe 401 si inicia sesión con `123456` y entra con la contraseña configurada (lo mismo para `recepcion@medialert.cl`).
- [x] Dado que abro la pantalla de login, cuando miro las credenciales demo, entonces solo veo las del paciente demo; no aparece `admin@` ni `123456`.

## Plan
- El seed lee las contraseñas de ADMIN y RECEPCION de la configuración en vez de usar valores fijos.
- Si falta alguna, el seed no crea a ese usuario y lo dice en la respuesta.
- Documentar las variables nuevas en `.env.example`, sin valores reales.
- La pantalla de login muestra solo las credenciales del paciente demo.
- Un e2e que ejecuta el seed con y sin las contraseñas y prueba el login.

## Decisiones (2026-12-18)
- El paciente demo usa la contraseña `demo-medialert`, escrita en el código: es pública a propósito y la pantalla de login la muestra.
- Si falta la contraseña de ADMIN o RECEPCION, el seed crea igual el paciente demo y los datos de ejemplo.
- Revisado: la app no tiene ninguna ruta ni pantalla para cambiar la contraseña, así que un visitante no puede dejar afuera al resto cambiando la del paciente demo. Si algún día se agrega, hay que bloquearla para el paciente demo.

## Decisiones (2026-12-19)
- Primer seed en producción (TiDB, vacía): se usa el `POST /seed/bootstrap` que ya existe, sin cambiar código. Con la base vacía no hay ningún ADMIN para llamar a `POST /seed/base`.
- **Orden obligatorio:** configurar `SEED_ADMIN_CONTRASENA` y `SEED_RECEPCION_CONTRASENA` en Render **antes** de llamar a `/seed/bootstrap`. Pasos: (1) configurar las dos contraseñas y `SEED_BOOTSTRAP_ENABLED=true`; (2) llamar una vez a `POST /seed/bootstrap`; (3) volver a `SEED_BOOTSTRAP_ENABLED=false`. Si se llama sin las contraseñas, solo se crea el paciente demo y no queda ningún ADMIN; se arregla configurándolas y llamando otra vez, porque el seed solo crea lo que falta.
- `/seed/bootstrap` y `/seed/base` llaman al mismo `SeedService.ejecutarSeedBase()`, así que el e2e de la 04a cubre los dos. El e2e propio de `/seed/bootstrap` queda pendiente en `docs/auditoria.md`.

## Fuera de alcance
- Actualizar usuarios que ya existen: la base de producción parte vacía.
- Cambiar el mínimo de 6 caracteres del registro.

---

## Historia (04b)
Como usuario de MediAlert, quiero que el login frene los intentos repetidos, para que nadie pueda adivinar mi contraseña probando miles de veces.

## Criterios de aceptación
- [x] Dado un cliente que ya hizo 5 intentos de login en el último minuto, cuando intenta otra vez, entonces recibe 429 con un mensaje claro, aunque la contraseña sea correcta.
- [x] Dado que un cliente está bloqueado, cuando otro cliente (otra IP) inicia sesión, entonces entra con normalidad.
- [x] Dado que pasó el minuto, cuando el cliente bloqueado vuelve a intentar, entonces el login responde como siempre.

## Plan
- Un límite de 5 peticiones por minuto por IP, solo en la ruta de login. Hay que preguntar antes de instalar `@nestjs/throttler`.
- Activar "trust proxy" para contar la IP real detrás del proxy de Render; sin eso, todos los usuarios compartirían una IP y se bloquearían entre sí.
- Revisar cuántos logins hace cada e2e existente. Si alguno pasa el límite, avisar antes de cambiar nada (los tests no se modifican para que pasen).
- Un e2e que hace 6 intentos y comprueba el 429.

## Decisiones (2026-12-19)
- Se instala `@nestjs/throttler` (aprobado), al llegar al verde del primer test.
- El número de proxies de confianza va en la variable `TRUST_PROXY_SALTOS`. Sin la variable no se confía en ningún proxy (así funciona en local). El valor para Render hay que medirlo en el deploy: no encontramos un número oficial.
- `TRUST_PROXY_SALTOS` solo acepta enteros de 0 en adelante. Con cualquier otro valor (`abc`, `-1`, `1.5`, `Infinity`) la app arranca igual, no confía en ningún proxy y deja un aviso en el log que nombra la variable. Un número válido pero equivocado no se puede detectar: por eso hay que medirlo en Render.
- Mensaje del 429: "Demasiados intentos de inicio de sesión. Espera un minuto y vuelve a intentarlo."
- Cuentan todos los intentos de login, también los correctos. El contador vive en memoria: se reinicia con cada deploy o reinicio.
- Tests aprobados (`test/login-limite-intentos.e2e-spec.ts`):
  1. Tras 5 intentos en un minuto, el sexto responde 429 con un mensaje claro, aunque la contraseña sea correcta.
  2. Con una IP bloqueada, otra IP inicia sesión con normalidad.
  3. Pasado el minuto, la IP bloqueada vuelve a iniciar sesión.
  4. Inventar IPs en `X-Forwarded-For` no evita el límite (agregado a los criterios originales).
  5. Con `TRUST_PROXY_SALTOS` inválido no confía en ningún proxy y avisa en el log (agregado a los criterios originales).

## Pendientes para la historia 05 (verificación manual)
- [ ] El mensaje del 429 se ve bien en la pantalla de login.
- [ ] Medir en Render cuántos proxies hay delante del backend, configurar `TRUST_PROXY_SALTOS` con ese número y comprobar que dos redes distintas no se bloquean entre sí. Hasta entonces, sin la variable, todos los usuarios de producción comparten los 5 intentos por minuto.

## Fuera de alcance
- Bloquear la cuenta tras varios fallos (estado guardado en la base).
- Límite en el registro y en otras rutas.
- Límite compartido entre varias instancias (Redis).

---

## Historia (04c)
Como personal de la clínica, quiero que el link de la videollamada lo genere siempre el sistema, para que un paciente no pueda dejar un link de phishing en una reserva.

## Criterios de aceptación
- [x] Dado un paciente con sesión, cuando reserva telemedicina enviando `linkTelemedicina`, entonces recibe 400 y no se crea la reserva.
- [x] Dado un paciente con sesión, cuando reserva telemedicina sin ese campo, entonces la reserva se crea con la sala que genera el sistema, igual que hoy.

## Plan
- Quitar el campo del DTO de reserva de telemedicina; la validación global ya responde 400 a los campos que sobran.
- El servicio usa solo la sala que genera el sistema.
- Quitar el campo del tipo del payload en el frontend (hoy no se envía).
- Un e2e con los dos casos.

## Fuera de alcance
- La lógica de bloqueo pesimista de reservas no se toca.
- Los links ya guardados en reservas existentes.

---

## Historia (04d)
Como responsable de la demo, quiero que la documentación de la API no sea pública salvo que la encienda a propósito, para no regalar el mapa completo de rutas.

## Criterios de aceptación
- [x] Dado que `SWAGGER_ENABLED` no es `true`, cuando alguien abre `/api`, entonces recibe 404.
- [x] Dado que `SWAGGER_ENABLED=true`, cuando abro `/api`, entonces veo la documentación como hoy.

## Plan
- Mover la configuración de Swagger a la configuración compartida, para que los e2e la usen igual que producción.
- Encenderla solo si `SWAGGER_ENABLED=true`; documentarla en `.env.example` para desarrollo.
- Un e2e con los dos casos.

## Decisiones (2026-12-21)
- `SwaggerModule.setup('api')` también publica `/api-json` y `/api-yaml`, que son el mismo mapa de rutas en otro formato. Con Swagger apagado, los tres responden 404 (agregado a los criterios originales).
- Swagger se enciende solo con el texto exacto `SWAGGER_ENABLED=true`, igual que las otras banderas (`SEED_BOOTSTRAP_ENABLED`, `WHATSAPP_ENABLED`). Con `TRUE`, `1`, `si` o cualquier otro valor queda apagado.
- Cuando Swagger está encendido, la app deja un aviso en el log (sin test), para que en Render se note si alguien lo encendió.
- En `.env.example` (el de la raíz) va `SWAGGER_ENABLED=false`, con el comentario "pon true en tu .env local para ver Swagger en desarrollo".
- Al final, un commit `docs` aparte actualiza README, TESTING.md, CLAUDE.md y `docs/auditoria.md`. En TESTING.md se aclara que Swagger necesita `SWAGGER_ENABLED=true`.
- Revisado: las rutas de Swagger se registran directo en Express, fuera de los controladores de Nest, así que los guards globales no las tocan. Encendido responde 200 sin token; apagado, la ruta no existe y responde 404 (no 401).
- Tests aprobados (`test/swagger-configurable.e2e-spec.ts`). Cada caso fija `SWAGGER_ENABLED` en el propio test, para no depender de la shell:
  1. Con `SWAGGER_ENABLED=true`, `GET /api` responde 200 con la página de Swagger, y `GET /api-json` trae el título "MediAlert API".
  2. Sin `SWAGGER_ENABLED`, `GET /api` responde 404.
  3. Sin `SWAGGER_ENABLED`, `GET /api-json` y `GET /api-yaml` también responden 404.
  4. Con `SWAGGER_ENABLED` en otro valor (`TRUE`, `1`, `si`), `GET /api` responde 404.

## Pendientes para la historia 05 (verificación manual)
- [ ] En producción Swagger queda apagado (Render no tiene `SWAGGER_ENABLED`). Para la verificación manual de TESTING.md, encenderlo un rato en Render y apagarlo al terminar, o usar la UI o curl.

## Fuera de alcance
- Proteger Swagger con usuario y contraseña.
- El `src/.env.example`, que está desactualizado (queda anotado como pendiente en `docs/auditoria.md`).

---

## Historia (04e)
Como usuario de MediAlert, quiero que la API responda con las cabeceras de seguridad estándar, para que el navegador me proteja de ataques comunes.

## Criterios de aceptación
- [x] Dado cualquier petición a la API, cuando llega la respuesta, entonces incluye `X-Content-Type-Options: nosniff` y no incluye `X-Powered-By`.
- [x] Dado `SWAGGER_ENABLED=true`, cuando abro `/api`, entonces la página sigue cargando bien. (Parte automática: `/api` responde 200 y sus scripts llegan como JavaScript. Que se vea bien en el navegador es la verificación manual M1.)

## Plan
- Agregar helmet en la configuración compartida. Hay que preguntar antes de instalar `helmet`.
- Un e2e que revisa las cabeceras y que `/api` carga.

## Decisiones (2026-12-21)
- Se instala `helmet` (aprobado), versión 8, al llegar al verde del primer test.
- helmet va con su configuración por defecto, sin ajustar la CSP. Si en la verificación manual Swagger muestra errores de CSP, se detiene y se decide.
- helmet va en la primera línea de `configurarApp`, antes de trust proxy, CORS y el pipe. En Express un middleware solo corre para las rutas registradas después de él, y `configurarSwagger` registra `/api` directo en Express: con helmet después, Swagger quedaría sin cabeceras.
- Se deja el `Strict-Transport-Security` (HSTS) que helmet manda por defecto, sin test propio: en Render (HTTPS) protege, y en local por http el navegador lo ignora.
- Revisado: la plantilla de Swagger carga sus scripts como archivos del mismo origen y solo usa estilos en línea, que la CSP por defecto permite. El frontend llama a la API con axios (CORS), también para descargar archivos, así que `Cross-Origin-Resource-Policy: same-origin` no debería bloquearlo. Las dos cosas se confirman a mano.
- Tests aprobados (`test/cabeceras-seguridad.e2e-spec.ts`):
  1. `GET /` responde con `X-Content-Type-Options: nosniff`.
  2. `GET /` no responde con `X-Powered-By`.
  3. Una respuesta de error (401 en una ruta protegida sin token) también trae `nosniff` (agregado a los criterios originales).
  4. Con `SWAGGER_ENABLED=true`, `GET /api` responde 200 con `nosniff`, y sus scripts (`swagger-ui-bundle.js`, `swagger-ui-init.js`) responden 200 como JavaScript (ampliado: protege el orden helmet → Swagger; el `Content-Type` se agregó el 2026-12-22 porque, con `nosniff`, el navegador bloquea un script que no venga como JavaScript).
- Verificación manual:
  - M1. Abrir `/api` con `SWAGGER_ENABLED=true` en el navegador: la página se ve, no hay errores de CSP en la consola y "Try it out" funciona.
  - M2. El frontend en local (Vite :5173) contra el backend con helmet: login, reservas y descarga de un archivo de Mis archivos funcionan.
  - M3. Lo mismo en producción (Vercel + Render), pendiente para la historia 05.

## Verificación manual pendiente (2026-12-22)
- [ ] M1 y M2: las verifica Randy a mano (2026-12-22, en la tarde).

## Pendientes para la historia 05 (verificación manual)
- [ ] M3: en producción (Vercel + Render), login, reservas y descarga de un archivo de Mis archivos funcionan con helmet.
- [ ] Comprobar en Render que `bcrypt` funciona en una instalación limpia (login y seed). Al instalar `helmet`, npm avisó que no ejecutó los scripts de instalación de `bcrypt` (`node-gyp rebuild`), `fsevents` y `unrs-resolver` ("install-scripts"). En local funciona porque `bcrypt` ya estaba compilado.

## Fuera de alcance
- Ajustar a mano la Content-Security-Policy del frontend (vive en Vercel).
- Quitar los orígenes localhost de CORS en producción.

---

## Historia (04f)
Como usuario que consulta la agenda, quiero un error claro si el médico no es un número válido, en vez de una respuesta rara.

## Criterios de aceptación
- [x] Dado `GET /agenda?medicoId=abc&fecha=2026-03-16`, cuando la API responde, entonces responde 400.
- [x] Dado un `medicoId` válido, cuando consulto la agenda, entonces la respuesta es la misma de hoy.

## Plan
- Validar `medicoId` como entero con `ParseIntPipe`, igual que en los demás controladores.
- Un e2e con los dos casos.

## Decisiones (2026-12-22)
- El 400 usa el mensaje por defecto de `ParseIntPipe` ("Validation failed (numeric string is expected)"), igual que `centros-medicos` y `telemedicina`. Los tests revisan solo el status. Un mensaje en español para todos los `ParseIntPipe` sería otra historia.
- `ParseIntPipe` también rechaza `1.5` y la falta de `medicoId`: se agrega un test que lo deja fijado (agregado a los criterios originales).
- Revisado: el frontend no llama a `GET /agenda` de la API (`/agenda` es una ruta de React que usa `/medicos/:id/disponibilidad`), así que el cambio no lo afecta.
- Tests aprobados (`test/agenda-medico-id.e2e-spec.ts`), en este orden:
  1. Con un `medicoId` válido, `GET /agenda` responde 200 con el médico (como número), la fecha y solo los bloques de ese día, como hoy. Es de caracterización: nace en verde y se comprueba con una mutación.
  2. `GET /agenda?medicoId=abc&fecha=2026-03-16` responde 400.
  3. `GET /agenda` con `medicoId` `1.5` o sin `medicoId` responde 400.

## Fuera de alcance
- `medicoId` negativo o `0` (`-1`, `0`): `ParseIntPipe` los acepta y la agenda responde 200 vacía, porque no hay médico con ese id. Queda como pendiente menor en `docs/auditoria.md`.
- Validar el formato de `fecha` (historia aparte, como `desde`/`hasta` en bloques horarios).

---

## Historia (04g)
Como responsable de la demo publicada, quiero que la app me avise al arrancar en Render si no configuré `TRUST_PROXY_SALTOS`, para no dejar a todos los usuarios compartiendo los mismos 5 intentos de login por minuto sin darme cuenta.

## Criterios de aceptación
- [x] Dado que existe `RENDER_EXTERNAL_URL` y falta `TRUST_PROXY_SALTOS`, cuando la app arranca, entonces deja un aviso en el log que nombra `TRUST_PROXY_SALTOS`.
- [x] Dado que no existe `RENDER_EXTERNAL_URL` (local, e2e), cuando la app arranca sin `TRUST_PROXY_SALTOS`, entonces no deja ese aviso.
- [x] Dado que existe `RENDER_EXTERNAL_URL` y `TRUST_PROXY_SALTOS` tiene un número válido, cuando la app arranca, entonces no deja ese aviso.

## Plan
- En `obtenerSaltosDeProxy` (`src/configurar-app.ts`), si la variable falta y existe `RENDER_EXTERNAL_URL` (Render la define sola en cada servicio web), avisar con el mismo logger `Proxy`.
- El comportamiento no cambia: sin la variable se sigue usando 0. Solo se agrega el aviso.
- Un e2e con los tres casos, con un logger falso como en la 04b.

## Decisiones (2026-12-22)
- Si `TRUST_PROXY_SALTOS` existe pero está vacía (`''` o solo espacios), cuenta como que falta: el código ya la trata así, y también avisa (agregado a los criterios originales).
- Texto del aviso: "TRUST_PROXY_SALTOS no está configurada y la app corre en Render (RENDER_EXTERNAL_URL). Se usa 0: todos los usuarios comparten el límite de intentos de login. Mide los proxies de Render y configura la variable." Los tests revisan solo que nombre `TRUST_PROXY_SALTOS`, como en la 04b.
- Revisado: `RENDER_EXTERNAL_URL` la define Render sola en cada servicio web, y el e2e no la define. Cada test la fija o la borra él mismo.
- Tests aprobados (`test/trust-proxy-aviso-render.e2e-spec.ts`), con un logger falso:
  1. Con `RENDER_EXTERNAL_URL` y sin `TRUST_PROXY_SALTOS`, al arrancar avisa en el log nombrando `TRUST_PROXY_SALTOS`.
  2. Sin `RENDER_EXTERNAL_URL` y sin `TRUST_PROXY_SALTOS`, al arrancar no deja ese aviso.
  3. Con `RENDER_EXTERNAL_URL` y `TRUST_PROXY_SALTOS=1`, al arrancar no deja ese aviso.
  4. Con `RENDER_EXTERNAL_URL` y `TRUST_PROXY_SALTOS` vacía (`''` o `'  '`), también avisa.
- Verificación manual (historia 05): al desplegar en Render sin la variable, el aviso aparece en los logs de Render.

## Fuera de alcance
- `TRUST_PROXY_SALTOS=0` escrito a propósito en Render: no avisa. Es una decisión explícita, aunque en Render 0 casi seguro está mal.
- Medir cuántos proxies tiene Render y configurar la variable (sigue en los pendientes de la 05).
- Detectar un número válido pero equivocado.
- Avisar en otras plataformas que no sean Render.

---

## Historia (04h)
Como responsable de la demo, quiero que el seed me avise cuando recorta espacios de la contraseña del personal que configuré, para saber con qué contraseña exacta voy a iniciar sesión.

## Criterios de aceptación
- [ ] Dado `SEED_ADMIN_CONTRASENA` con espacios al principio y al final, cuando ejecuto el seed, entonces `admin@medialert.cl` entra con la contraseña recortada, la versión con espacios da 401 y la respuesta trae un aviso de que se recortaron los espacios.
- [ ] Dado `SEED_ADMIN_CONTRASENA` con solo espacios, cuando ejecuto el seed, entonces no se crea `admin@medialert.cl` y la respuesta avisa que falta la variable, igual que hoy.

## Plan
- En `crearPersonalSiHayContrasena` (`src/seed/seed.service.ts`), seguir recortando los espacios, y si el valor configurado cambió al recortarlo, agregar un aviso en `avisos`.
- Vale igual para `SEED_RECEPCION_CONTRASENA`, porque las dos pasan por la misma función.
- Documentar en el README que el seed recorta los espacios y lo avisa.
- Un e2e con los dos casos.

## Decisiones (2026-12-22)
- Cambio respecto del plan original (guardar la contraseña tal cual): se siguen recortando los espacios, porque lo más probable es pegar un secreto en Render con un espacio o un salto de línea al final sin darse cuenta. El problema del code review (el seed decía que creó al admin sin explicar con qué contraseña) se resuelve con el aviso.
- Texto del aviso: "Se recortaron espacios al principio o al final de SEED_ADMIN_CONTRASENA: admin@medialert.cl entra con la contraseña sin esos espacios." (con la variable y el correo de cada caso). Los tests revisan que el aviso nombre la variable y hable de espacios.
- Solo se prueba `admin@`: `recepcion@` pasa por la misma función.
- Tests aprobados (`test/seed-contrasena-recortada.e2e-spec.ts`):
  1. Con `SEED_ADMIN_CONTRASENA` con espacios al principio y al final, `admin@` entra con la contraseña recortada, la versión con espacios da 401 y la respuesta del seed trae el aviso.
  2. Con `SEED_ADMIN_CONTRASENA` con solo espacios, no crea `admin@` y la respuesta avisa que falta la variable.

## Fuera de alcance
- Cambiar contraseñas de usuarios que ya existen (el seed solo crea lo que falta).
- Recortar espacios en el login o en el registro.
