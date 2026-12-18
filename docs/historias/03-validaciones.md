# 03 · Errores claros y validaciones

> Estado: división aceptada (orden 03a → 03b → 03c → 03d, separadas). **03a terminada** (2026-12-15); **03b terminada** (2026-12-15); **03c terminada** (2026-12-16); **03d terminada** (2026-12-17).
> Decisiones (2026-12-15): texto del 409 aceptado; en la 03b, `estado`, `modalidad` y `medicoId` inválidos también responden 400; en la 03c, el `OPTIONS` rechazado solo tiene que "no ser 500" (sin fijar el código) y el aviso usa el `Logger` de Nest con contexto `'CORS'`; decisiones de 03c y 03d anotadas al final.
> Contexto: `docs/auditoria.md`, §2 "Validación de DTOs" y "CORS / HTTP", mejora 4 (§6) y "Pendientes del code review" (02b, 02c y tras la 02d).

## División propuesta

La historia original ("errores claros y validaciones") junta cinco arreglos de cuatro zonas distintas: necesitaría unos 8 criterios. Se propone dividirla en cuatro historias pequeñas, cada una con su propio e2e:

- **03a · Centros médicos con errores claros.** Como personal de la clínica, quiero que al borrar un centro con médicos, o al pedir un centro con un id que no es un número, la API me diga qué pasó (409 o 400), para entender el error en vez de recibir un 500 o un 404 confuso.
- **03b · Listados con límite.** Como dueño de la demo, quiero que los listados de auditoría y de bloques horarios rechacen tamaños de página absurdos o que no son números, para que nadie pueda llevarse la tabla entera de una vez ni provocar errores con `NaN`.
- **03c · CORS sin 500.** Como dueño de la demo, quiero que una petición desde un origen no permitido se rechace sin un error 500, para que el log no se llene de trazas falsas y el rechazo se vea limpio.
- **03d · Tokens con usuario inválido rechazados.** Como clínica, quiero que la API rechace los tokens cuyo usuario (`sub`) no es un entero positivo, para que un token manipulado no entre como "usuario 0" o con un id raro.

Orden sugerido: 03a primero (la auditoría lo anota dos veces y pide una historia con su propio test), luego 03b, 03c y 03d.

---

## Historia (03a)
Como personal de la clínica, quiero que al borrar un centro con médicos, o al pedir un centro con un id que no es un número, la API me diga qué pasó (409 o 400), para entender el error en vez de recibir un 500 o un 404 confuso.

## Criterios de aceptación
- [x] Dado que tengo sesión como ADMIN o RECEPCION y existe un centro médico con al menos un médico, cuando intento borrarlo, entonces recibo 409 con un mensaje que explica que tiene médicos, y el centro y sus médicos siguen ahí.
- [x] Dado que uso un id que no es un número entero (por ejemplo `abc`), cuando pido, modifico o borro `/centros-medicos/abc` (con la sesión que cada ruta exige), entonces recibo 400.
- [x] Dado que el centro no tiene médicos y el id es válido, cuando lo pido, modifico o borro, entonces funciona igual que hoy (el e2e de la 02b sigue en verde).

## Plan
- Un e2e en su propio archivo, contra la base de test: crea un centro con un médico, lo intenta borrar como personal y comprueba 409 y que el centro sigue en la base.
- El mismo e2e llama a las tres rutas con `abc` y comprueba 400 (GET sin sesión, porque es pública; PATCH y DELETE como personal, porque sin sesión responden 401 antes de mirar el id).
- Al borrar, el servicio revisa primero si el centro tiene médicos; si los tiene, responde "conflicto", igual que ya hace el borrado de bloques horarios con las reservas.
- Las tres rutas validan que el id sea un entero, como los demás controladores.
- Sin cambios en el frontend: hoy no borra centros médicos.

## Fuera de alcance
- La carrera entre la revisión y el borrado (si alguien crea un médico justo en medio, la clave foránea sigue protegiendo los datos; solo saldría un 500 muy improbable).
- La carrera al borrar un bloque horario (auditoría, pendientes 02c punto 4): toca bloqueo pesimista y necesita su propia historia y su propio test.
- `ParseIntPipe` en otros controladores (`agenda`, filtros de `bloques-horarios`).
- Borrar los `@UseGuards` repetidos.

## Sugerencias aceptadas
- Texto del 409: "El centro médico tiene médicos asociados y no se puede eliminar". El test lo comprueba.
- Copiar el estilo de `BloquesHorariosService.remove`, que ya responde 409 cuando el bloque tiene reservas: los dos borrados quedan consistentes, sin crear nada nuevo.

---

## Historia (03b)
Como dueño de la demo, quiero que los listados de auditoría y de bloques horarios rechacen tamaños de página absurdos o que no son números, para que nadie pueda llevarse la tabla entera de una vez ni provocar errores con `NaN`.

## Criterios de aceptación
- [x] Dado que tengo sesión como ADMIN o RECEPCION, cuando pido la auditoría con un `limite` fuera de 1–100 o que no es un entero (por ejemplo `0`, `101`, `abc`), entonces recibo 400; y si no mando `limite`, recibo como máximo los 50 registros más recientes, como hoy.
- [x] Dado que pido el listado público de bloques horarios, cuando mando una `pagina` menor que 1 o un `limite` fuera de 1–100, o alguno que no es un entero (por ejemplo `limite=1000000` o `limite=abc`), entonces recibo 400.
- [x] Dado que pido el listado público de bloques horarios, cuando mando un `estado` que no es `DISPONIBLE`, `RESERVADO` ni `BLOQUEADO`, una `modalidad` que no es `PRESENCIAL` ni `TELEMEDICINA`, o un `medicoId` que no es un entero positivo (por ejemplo `estado=FOO`, `modalidad=foo`, `medicoId=abc`), entonces recibo 400.
- [x] Dado que pido los bloques horarios con valores válidos (con o sin `estado`, `medicoId`, `desde`, `hasta`, `modalidad`, `pagina`, `limite`), cuando llega la respuesta, entonces trae los mismos datos y el mismo `meta` que hoy (por defecto página 1 y límite 10).

## Plan
- Un e2e en su propio archivo, contra la base de test: pide la auditoría como personal con `limite` inválido (400) y sin `limite` (200, como máximo 50 registros).
- El mismo e2e pide los bloques sin sesión con `pagina`, `limite`, `estado`, `modalidad` y `medicoId` inválidos (400), y con filtros válidos (200, con el `meta` esperado).
- Auditoría: la ruta recibe un objeto de query con un solo campo, `limite` (entero de 1 a 100, por defecto 50), y deja de convertir el texto a mano.
- Bloques horarios: la ruta usa el DTO de query que ya existe para este listado, con `desde` y `hasta` añadidos; deja de convertir cada parámetro con `Number()`.
- Sin cambios en el frontend: hoy no llama a ninguna de las dos rutas.

## Fuera de alcance
- Paginar la auditoría (`pagina`, `meta`): solo se acota el tamaño.
- Validar el formato de fecha de `desde` y `hasta`.
- `ParseIntPipe` y DTOs de query en `agenda` y `telemedicina`.
- ~~Tipar `filtros: any` en `BloquesHorariosService.findAll`.~~ Hecho en el refactor de la 03b: ahora es `ListarBloquesDto`.
- Borrar los `@UseGuards` repetidos.

## Notas
- Con el cambio de nombre, `?limit=` en auditoría pasa a responder 400 (`forbidNonWhitelisted`). El frontend no lo usa.
- Un parámetro vacío responde 400 en vez de usar el valor por defecto (anotado tras el code review de la historia 03, 2026-12-18): `?limite=` en auditoría, y `?pagina=` o `?limite=` en bloques horarios. `@IsOptional()` solo salta los valores ausentes; el texto vacío se convierte en `0` y no pasa `@Min(1)`. Antes, `limit=` en auditoría daba 50 registros y bloques usaba página 1 y límite 10. El frontend no llama a estas rutas.

## Sugerencias aceptadas
- Reutilizar `ListarBloquesDto` (`src/bloques-horarios/dto/listar-bloques.dto.ts`), que ya existe y nadie usa, en vez de crear otro: evita dos DTOs para el mismo listado.
- Un DTO propio de un solo campo para auditoría, sin reutilizar `PaginacionDto`: este trae `pagina` (que auditoría no usa) y su límite por defecto es 10, no 50.

---

## Historia (03c)
Como dueño de la demo, quiero que una petición desde un origen no permitido se rechace sin un error 500, para que el log no se llene de trazas falsas y el rechazo se vea limpio.

## Criterios de aceptación
- [x] Dado un origen que no está en la lista permitida (por ejemplo `https://otro-sitio.example`), cuando hace una petición a una ruta pública (`GET /`) o la consulta previa del navegador (`OPTIONS`), entonces la respuesta no es 500 y no trae `Access-Control-Allow-Origin`.
- [x] Dado ese mismo origen no permitido, cuando llega la petición, entonces queda en el log un aviso (no un error con traza) que dice el origen rechazado.
- [x] Dado un origen permitido (por ejemplo `http://localhost:5173`) o una petición sin origen, cuando llega, entonces funciona igual que hoy: el origen permitido recibe `Access-Control-Allow-Origin` con su origen.

## Plan
- Un e2e en su propio archivo, contra la base de test, que arranca la app con la misma configuración que producción.
- Pide `GET /` y `OPTIONS /` con un origen no permitido: comprueba que no es 500 y que no viene la cabecera; espía el log y comprueba un solo aviso con el origen.
- El mismo e2e pide `GET /` con un origen local permitido y comprueba que la cabecera trae ese origen.
- En la configuración de CORS, un origen no permitido deja de ser un error: se responde "no permitido" y se deja un aviso en el log con el origen.
- Sin cambios en el frontend: siempre llama desde un origen permitido.

## Fuera de alcance
- Quitar los orígenes de localhost en producción (auditoría §2, "CORS / HTTP").
- Responder 403 a los orígenes no permitidos: la protección de CORS la aplica el navegador.
- Fijar el código del `OPTIONS` rechazado (probablemente 404): basta con que no sea 500.
- Limitar cuántos avisos se escriben si un mismo origen insiste (un aviso por rechazo; rate limit del log).
- Cambiar cómo se leen `CORS_ORIGINS`, `RENDER_EXTERNAL_URL` y `BACKEND_PUBLIC_URL`.

## Notas
- CORS lo aplica el navegador: desde la 03c, el servidor procesa la petición de un origen no permitido (llega al controlador), pero la respuesta sale sin `Access-Control-Allow-Origin` y el navegador no deja leerla.
- Corrección (code review de la historia 03, 2026-12-18): antes de la 03c esto no era así. El error en el callback de CORS cortaba la petición antes del controlador (con 500). Con la 03c, una petición simple desde otro sitio (por ejemplo, un formulario a una ruta pública como `POST /autenticacion/registrar`) sí ejecuta la acción. El riesgo es bajo: la API usa el token en la cabecera `Authorization`, no en cookies, así que otro sitio no puede actuar con la sesión de un usuario, y las rutas públicas ya se pueden llamar directo sin navegador. Responder 403 a estos orígenes queda como candidato a historia en `docs/auditoria.md` (pendientes).

## Sugerencias aceptadas
- Usar el `Logger` de Nest con contexto `'CORS'`, como otras partes de `src`: el aviso sale con el mismo formato que el resto del log y el test lo puede espiar sin tocar la consola.

---

## Historia (03d)
Como clínica, quiero que la API rechace los tokens cuyo usuario (`sub`) no es un entero positivo, para que un token manipulado no entre como "usuario 0" o con un id raro.

## Criterios de aceptación
- [x] Dado un token real obtenido del login, cuando lo uso en una ruta de paciente (`GET /reservas/mis`), entonces funciona igual que hoy (200).
- [x] Dado un token real obtenido del registro, cuando lo uso en esa misma ruta, entonces también funciona (200).
- [x] Dado un token bien firmado con un `sub` que no es un entero positivo (`""`, `"0"`, `0`, `-5`, `"-5"`, `1.5`, `"1.5"`, `"0x1"`, `"1e3"`, `" 5"`), cuando lo uso, entonces recibo 401 y ningún dato.

## Plan
- Un e2e en su propio archivo (`test/tokens-sub-invalido.e2e-spec.ts`), contra la base de test: registra un paciente, entra con login y usa los dos tokens reales; luego prueba los tokens fabricados con `sub` inválido.
- En `JwtGuard`, un `sub` de texto solo se convierte si son solo dígitos, y el id tiene que ser un entero seguro mayor que cero.

## Fuera de alcance
- Unificar el tipo del `sub` entre login y registro (pendiente anotado en las decisiones).
- Comprobar que el usuario del token existe en la base.

## Notas
- Antes del arreglo, un token con `sub: "0x1"` entraba como el usuario 1 y veía sus reservas (200 en el e2e). Los demás casos entraban al guard y respondían 404 en vez de 401.

---

## Decisiones para 03b, 03c y 03d (se refinan al llegar a cada una)
- **03b, auditoría:** el tope de `limit` es 100; un valor fuera de rango (o que no sea un entero) responde 400. Por defecto siguen siendo 50. El parámetro pasa a llamarse `limite`, como en `PaginacionDto` (decidido 2026-12-15; hoy el frontend no lo usa).
- **03b, bloques horarios:** un DTO de query con la paginación de `PaginacionDto` (página desde 1, límite de 1 a 100, por defecto 10; igual que hoy) que declara también todos los filtros actuales (`estado`, `medicoId`, `desde`, `hasta`, `modalidad`), porque `forbidNonWhitelisted` rechazaría los que falten. Hoy el frontend no llama a esta ruta.
- **03c, CORS:** un origen no permitido no responde 500, la respuesta no trae `Access-Control-Allow-Origin` y queda un aviso en el log con el origen rechazado.
- **03d, `sub`:** se acepta exactamente lo que produce el login, comprobado con un test que use un token obtenido de un login real. Revisión del código (2026-12-15):
  - El login firma `{ sub: usuario.id }` (`autenticacion.service.ts`, `firmarToken`) sin convertir el id.
  - `Usuario.id` es una columna `bigint`, y la configuración de TypeORM no fija `bigNumberStrings`/`supportBigNumbers`. Con el driver de MySQL, los `bigint` leídos de la base suelen llegar como **texto** (`"5"`), aunque la entidad diga `number`. Si es así, el login firma `sub: "5"`, no `sub: 5`.
  - El registro también firma un token, pero con el id que devuelve el `save` del insert, que podría ser un número. El login y el registro podrían firmar tipos distintos.
  - El guard de hoy acepta los dos (número o texto convertible).
  - **Sin confirmar:** el tipo real se ve en la fase Rojo de la 03d, con el test del login real.
  - **Decidido (2026-12-15):** se acepta un entero positivo como número (`5`) o como texto de solo dígitos (`"5"`); todo lo demás responde 401 (`""`, `"0"`, `0`, negativos, decimales, textos como `"0x1"`). Si el login y el registro firman tipos distintos, unificarlo va en otra historia, no en la 03d.
  - **Pendiente para otra historia (decidido 2026-12-17):** unificar el `sub` como texto, firmando siempre `String(usuario.id)` en `firmarToken`. El estándar de JWT define `sub` como texto, y así un mismo usuario recibe el mismo tipo entre por login o por registro. No va en la 03d.
