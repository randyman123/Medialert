# 02 · Autorización

> Estado: división aceptada (orden 02a → 02b → 02c → 02d). **02a terminada** (aprobada 2026-12-10, terminada 2026-12-11); **02b terminada** (aprobada 2026-12-11, terminada 2026-12-11); **02c terminada** (aprobada 2026-12-12, terminada 2026-12-12); **02d terminada** (aprobada 2026-12-12, terminada 2026-12-14).
> Decisiones: "personal autorizado" = ADMIN y RECEPCION (sin MEDICO); el paciente recibe 403 también en su propia ficha por ahora; 02a y 02b se prueban con un e2e y tokens firmados con el secreto de test. En la 02b, los GET de centros médicos y bloques siguen públicos; el refactor `ROLES_PERSONAL` va antes del primer test y solo reemplaza las copias exactas de ADMIN + RECEPCION (alcance A). En la 02c (2026-12-12), `GET /` queda público como health check, y la 02c se divide en 02c (rutas protegidas por defecto) y 02d (rol del token). La 02d valida solo el rol; comprobar el usuario contra la base queda para más adelante. En la 02d (2026-12-12), un token con rol desconocido responde 401 (el token no es válido); las rutas públicas siguen ignorando el token; el e2e va en un archivo propio, como en 02a y 02b.
> Contexto: `docs/auditoria.md`, §2 Autorización (hallazgos críticos y altos) y mejora 1 (§6).

## División propuesta

La historia original ("solo el personal autorizado accede a datos de pacientes y modifica centros médicos y la agenda") necesita más de 3 criterios, así que se divide en tres:

- **02a · Datos de pacientes protegidos.** Como clínica, quiero que solo el personal autorizado vea los datos de los pacientes y el listado de todas las reservas, para proteger su información.
- **02b · Catálogo y agenda protegidos.** Como clínica, quiero que solo el personal autorizado pueda crear, modificar o borrar centros médicos y borrar bloques de la agenda, para que nadie borre datos de la demo.
- **02c · Rutas protegidas por defecto.** Como dueño de la demo, quiero que cualquier ruta nueva exija sesión salvo que se marque como pública, para no volver a dejar huecos por olvido.
  - Hallazgo (2026-12-11, durante la 02a): `RolesGuard` deja pasar a todos cuando `@Roles` está vacío o no existe (fail-open). La 02c debería negar por defecto.
  - Hallazgo (2026-12-11, code review de la 02a): la rama agrega `AppController` a `AppModule`, así que producción expone `GET /` ("Hello World!") sin guard ni `@Public()`. Al activar los guards globales, decidir si queda como health check marcado `@Public()` o se quita (el e2e `app.e2e-spec.ts` lo usa).
  - Hallazgo (2026-12-11, code review de la 02a): `JwtGuard` confía en el `rol` y el `sub` del token sin comprobarlos (ni contra `RolUsuario` ni contra la base de datos). Si a un ADMIN se le baja el rol o se borra su cuenta, su token sigue pasando `@Roles` hasta que vence. Mínimo: validar que `rol` sea un valor de `RolUsuario`. → Va a la 02d.
  - Al refinarla (2026-12-12) necesitaba más de 3 criterios, así que se separó la 02d.
- **02d · Tokens con rol desconocido rechazados.** Como clínica, quiero que la API rechace los tokens cuyo rol no existe en el sistema, para que un token manipulado o antiguo no entre a ninguna parte. *(Solo valida el rol contra `RolUsuario`; comprobar el usuario contra la base, por cuentas borradas o con el rol bajado, queda para más adelante.)*

Historia 02 terminada: 02a, 02b, 02c y 02d listas.

---

## Historia (02d)
Como clínica, quiero que la API rechace los tokens cuyo rol no existe en el sistema, para que un token manipulado o antiguo no entre a ninguna parte.

## Criterios de aceptación
- [x] Dado que tengo un token bien firmado pero con un rol que no existe (por ejemplo `SUPERADMIN`, o `admin` en minúsculas), cuando llamo a una ruta protegida, entonces recibo 401 y ningún dato.
- [x] Dado que tengo un token con cualquiera de los roles que existen (ADMIN, RECEPCION, MEDICO, PACIENTE), cuando llamo a las rutas, entonces responden igual que hoy (los e2e de 02a, 02b y 02c siguen en verde).
- [x] Dado que tengo un token con un rol que no existe, cuando llamo a una ruta pública, entonces funciona igual que hoy.

## Plan
- Un e2e en su propio archivo, con tokens firmados con el secreto de test: un rol inventado y el mismo rol en minúsculas, contra una ruta protegida que hoy responde 403 con esos tokens. Comprueba 401 y que no vuelve ningún dato.
- El mismo e2e prueba ese token contra una ruta pública y comprueba que sigue respondiendo como hoy.
- El guard de sesión, además de comprobar que el rol es texto, comprueba que sea uno de los roles del sistema. Si no lo es, el token es inválido (401).
- Sin consultar la base, sin cambios en el login ni en el frontend (hoy el frontend no trata el 401 de forma especial).

## Fuera de alcance
- Comprobar el usuario del token contra la base de datos (cuentas borradas o con el rol bajado).
- Validar el `sub` más allá de lo que ya se valida (que sea un número).
- Rechazar tokens malos en las rutas públicas (hoy esas rutas no miran el token).
- Borrar los `@UseGuards` repetidos en cada controlador (refactor pendiente de la 02c).
- Darle uso al rol MEDICO, vencimiento o revocación de tokens, rate limiting.

## Sugerencias aceptadas
- E2e en un archivo propio para la 02d, como en 02a y 02b (descartado agregarlo al e2e de la 02c).
- Las rutas públicas siguen ignorando el token, aunque traiga un rol desconocido: así un token viejo no rompe el login ni el catálogo.

---

## Historia (02c)
Como dueño de la demo, quiero que cualquier ruta nueva exija sesión y un rol declarado, salvo que se marque como pública, para no volver a dejar huecos por olvido.

## Criterios de aceptación
- [x] Dado que no tengo sesión, cuando llamo a una ruta que no está marcada como pública, entonces recibo 401.
- [x] Dado que tengo sesión con cualquier rol, cuando llamo a una ruta que no declara qué roles la usan, entonces recibo 403.
- [x] Dado que no tengo sesión, cuando uso las rutas públicas de hoy (login, registro, catálogo, agenda y `GET /`), entonces funcionan igual que hoy.

## Plan
- Un e2e que arranca la app con una ruta de prueba sin marcar (solo existe en el test) y comprueba 401 sin sesión y 403 con sesión.
- El mismo e2e recorre sin token **las 18 rutas públicas de hoy** (listadas abajo), para que un `@Public()` olvidado en cualquiera se detecte. Cada ruta debe responder lo mismo que hoy y nunca 401: por ejemplo, login y registro sin body dan 400, y `POST /seed/bootstrap` da el 403 "Seed bootstrap deshabilitado" porque en el e2e está apagado.
- Los guards de sesión y de rol pasan a aplicarse a toda la app, en vez de controlador por controlador.
- El guard de rol niega cuando la ruta no declara roles (deja de "dejar pasar a todos").
- Las rutas públicas de hoy se marcan como públicas de forma explícita; `GET /` queda como health check público. Los e2e de 02a y 02b siguen en verde; sin cambios en el frontend.

Las 18 rutas públicas de hoy (17 sin marcar + `POST /seed/bootstrap`, que ya tiene `@Public()`): `GET /`; `POST /autenticacion/registrar`, `POST /autenticacion/login`; `GET /centros-medicos`, `GET /centros-medicos/:id`; `GET /especialidades`, `GET /especialidades/:id`, `GET /especialidades/:id/fechas-disponibles`, `GET /especialidades/:id/medicos-disponibles`; `GET /medicos`, `GET /medicos/:id`, `GET /medicos/:id/disponibilidad`; `GET /bloques-horarios`; `GET /agenda`; `GET /telemedicina/especialidades`, `GET /telemedicina/medicos/:especialidadId`, `GET /telemedicina/horarios/:medicoId`; `POST /seed/bootstrap`.

## Fuera de alcance
- Validar el rol del token contra los roles que existen (02d).
- Comprobar el usuario del token contra la base de datos (cuentas borradas o con el rol bajado).
- Borrar los `@UseGuards` que quedan repetidos en cada controlador (posible refactor posterior).
- El rol MEDICO, cerrar `POST /seed/bootstrap`, rate limiting, `ParseIntPipe` en centros médicos, el 500 al borrar un centro con médicos.

## Sugerencias aceptadas
- Ruta de prueba solo en el e2e: un controlador mínimo agregado al módulo de test. Es la única forma de probar una "ruta nueva olvidada" sin tocar el código de producción.
- Mantener los `@UseGuards` actuales durante esta historia: son redundantes pero inofensivos, y quitarlos es un refactor aparte protegido por los e2e.

## Refactors
- **Hecho (2026-12-12):** función compartida `configurarApp` (`src/configurar-app.ts`: CORS y `ValidationPipe` global), usada en `main.ts` y en todos los e2e. Motivo: el e2e no pasa por `main.ts`, así que sin el pipe login y registro sin body daban 500 en vez de 400. Swagger y `listen` se quedan en `main.ts`.
- **Pendiente:** borrar los `@UseGuards(JwtGuard, RolesGuard)` repetidos en cada controlador; con los guards globales sobran. Protegido por los e2e.

---

## Historia (02b)
Como clínica, quiero que solo el personal autorizado pueda crear, modificar o borrar centros médicos y borrar bloques de la agenda, para que nadie borre datos de la demo.

## Criterios de aceptación
- [x] Dado que no tengo sesión, cuando intento crear, modificar o borrar un centro médico, o borrar un bloque de la agenda, entonces recibo 401 y el dato queda igual que antes.
- [x] Dado que tengo sesión como PACIENTE, cuando intento esas mismas acciones, entonces recibo 403 y el dato queda igual que antes.
- [x] Dado que tengo sesión como ADMIN o RECEPCION, cuando hago esas mismas acciones, entonces funcionan igual que hoy.

## Plan
- (Antes del primer test) Refactor `ROLES_PERSONAL` en su propio commit, protegido por el e2e de la 02a y el type-check.
- Un test e2e contra la base de test: crea un centro y un bloque en la base, intenta las acciones sin sesión, como paciente y como personal, y comprueba 401 / 403 / éxito, y que el dato sigue ahí cuando se rechaza.
- Crear, modificar y borrar centros médicos pasan a exigir sesión y rol de personal (ADMIN, RECEPCION).
- Borrar un bloque de la agenda exige sesión y rol de personal; crear bloque sigue como está.
- Los listados y detalles (centros y bloques) siguen públicos; sin cambios en el frontend.

## Fuera de alcance
- Guards globales, `@Public()` y negar por defecto en `RolesGuard` (02c).
- Validar `rol`/`sub` del token en `JwtGuard` (02c).
- Cambiar qué pasa al borrar un bloque ya reservado (lógica de reservas y bloqueo pesimista intactos).
- `Number(id)` sin `ParseIntPipe` en centros médicos (auditoría §2, validación).
- El rol MEDICO, contraseñas demo, `POST /seed/bootstrap`, rate limiting.

## Sugerencias aceptadas
- Mismas decisiones de la 02a: personal = ADMIN y RECEPCION; tokens del e2e firmados con el secreto de test.
- Refactor `ROLES_PERSONAL` con alcance A: solo las 11 copias exactas de `@Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)`; las mezclas con PACIENTE (mis-archivos, telemedicina) quedan como están.

---

## Historia (02a)
Como clínica, quiero que solo el personal autorizado vea los datos de los pacientes y el listado de todas las reservas, para proteger su información.

## Criterios de aceptación
- [x] Dado que no tengo sesión, cuando pido el listado de pacientes o el detalle de un paciente, entonces recibo 401 y ningún dato.
- [x] Dado que tengo sesión como PACIENTE, cuando pido el listado de pacientes, el detalle de un paciente o el listado de todas las reservas, entonces recibo 403 y ningún dato.
- [x] Dado que tengo sesión como ADMIN o RECEPCION, cuando pido esos mismos datos, entonces los recibo igual que hoy.

## Plan
- Un test de extremo a extremo (contra la base de test) que pida esas rutas sin sesión, como paciente y como personal, y compruebe 401 / 403 / 200.
- Las rutas de pacientes pasan a exigir sesión y rol de personal (ADMIN, RECEPCION).
- El listado general de reservas exige rol de personal; "mis reservas" del paciente sigue igual.
- Sin cambios en el frontend: hoy no llama a ninguna de estas rutas.

## Fuera de alcance
- Centros médicos y borrar bloques de la agenda (historia 02b).
- Guards globales y `@Public()` (historia 02c).
- Que un paciente vea su propia ficha de paciente.
- El rol MEDICO, contraseñas demo, `POST /seed/bootstrap`, `linkTelemedicina`, rate limiting del login.
- Cambiar la lógica de reservas (bloqueo pesimista incluido).

## Sugerencias aceptadas
- Empezar el ciclo TDD por un e2e y no por un unitario: el hueco está en qué guards tiene cada ruta, y eso solo se ve arrancando la app. La auditoría (§4, punto 4) lo pide justamente para evitar regresiones.
- Obtener los tokens del e2e firmando el JWT con el secreto de test que ya fija la preparación del e2e (`test/e2e-env.ts`), sin depender del seed.
