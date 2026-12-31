# 07 · Integración continua con GitHub Actions

> Estado: **✅ terminada** (2026-12-31). Aprobada el 2026-12-27; 07a y 07b terminadas el 2026-12-27, 07c y 07d el 2026-12-31. Orden 07a → 07b → 07c → 07d (agregada el 2026-12-31). Ramas: `chore/ci-github-actions` (07a, PR #7), `chore/dependabot` (07b y 07c) y `chore/mysql-clave-publica` (07d).
> Decisiones (2026-12-27): Node 26, como Render, fijado en un `.nvmrc` que el workflow lee con `node-version-file`. Lint de los archivos cambiados con la opción (a): quien toca un archivo con errores de lint antiguos los arregla en ese cambio. Antes, en un commit aparte, `eslint --fix` solo para los errores de formato. El ruleset de `main` no tiene bypass (tampoco para el admin) y bloquea el push directo. Dependabot: actualizaciones de seguridad para todo, más actualizaciones semanales de versión, agrupadas, para el npm del backend y para las GitHub Actions. El frontend solo recibe las de seguridad, porque CI no lo revisa. Se acepta la sección de CI en `CLAUDE.md`. El frontend en CI va al backlog.
> Contexto: el repo es público, así que los rulesets y Actions son gratis. `main` no tenía protección. Los e2e fijan MySQL en `localhost:3307` con las credenciales de `docker-compose.yml`, así que un MySQL de servicio con esos mismos datos no necesita secretos. Al aprobarla, `test/` pasaba el lint, pero 26 archivos de `src/` tenían 69 errores y 5 avisos. `npm test` (unitarios) falla por los stubs de `nest g`.

## División

- **07a · El check de CI corre en cada PR y en cada push a main** (workflow + `.nvmrc` + sección en `CLAUDE.md`; ✅ terminada el 2026-12-27, PR #7).
- **07b · No se puede unir a main si el check falla** (ruleset, configurado a mano en GitHub + checklist; ✅ terminada el 2026-12-27).
- **07c · Dependabot propone actualizaciones** (configuración + ajustes del repo; ✅ terminada el 2026-12-31).
- **07d · Permitir que los tests se conecten a MySQL sin TLS con mysql2 3.26+** (variable nueva + tests; aprobada el 2026-12-31; ✅ terminada el 2026-12-31, PR #20). Decisiones: mysql2 sube a `^3.27.0` en la misma rama; en `ci.yml` basta un comentario; con `DB_SSL=true` la opción no se activa nunca.

---

## 07a · El check de CI corre en cada PR y en cada push a main

Como desarrollador, quiero que cada PR y cada push a main corran el chequeo de tipos, el lint de lo cambiado y las dos suites e2e, para saber que algo se rompió antes de unirlo.

### Criterios de aceptación
- [x] Dado un PR hacia main, cuando lo abro o le subo commits, entonces el PR muestra un check que corre tsc, el lint de los archivos cambiados, los e2e en America/Santiago y los e2e en UTC, y queda verde si todo pasa. *(PR #7, commit `8ce1c9e`: los cuatro pasos en verde. Igual en #20, #21 y #22.)*
- [x] Dado un cambio que rompe cualquiera de esos cuatro pasos, cuando corre el check, entonces queda rojo y el log muestra qué paso falló. *(Visto en rojo: lint, con un error a propósito en el PR #7, commit `77b0376`; e2e de Santiago, en los PR #12, #16 y #19. No se han visto en rojo tsc ni los e2e en UTC, pero usan el mismo mecanismo: ningún paso ignora sus fallos.)*
- [x] Dado que el check corre, entonces no usa secretos del repo ni servicios externos (solo un MySQL desechable), y funciona igual en un PR de Dependabot. *(El workflow no usa `secrets` y el repo no tiene ninguno; los PR #10, #11 y #21 de Dependabot pasaron el check.)*

### Plan
- Un workflow que se activa con `pull_request` y con push a main, en Ubuntu, con Node desde `.nvmrc` y caché de npm.
- Un MySQL 8 de servicio con el mismo puerto y las mismas credenciales del docker compose local, y espera a que esté listo antes de los e2e.
- Pasos en orden: instalar dependencias, tsc con `tsconfig.build.json`, lint solo de los `.ts` que cambiaron respecto de main (si no cambió ninguno, se salta), `test:e2e` y `test:e2e:utc`.
- Se prueba con el PR de esta rama: primero verde, y después con un error a propósito para verlo rojo (ese error se quita con un commit después).

### Fuera de alcance
- Tests unitarios (`npm test`), frontend (build/lint), despliegue automático, LocalStack, cobertura.
- Arreglar los errores de lint antiguos que no son de formato.

---

## 07b · No se puede unir a main si el check falla

Como dueño del repo, quiero que GitHub bloquee el merge de un PR con el check en rojo, para que a producción no llegue código roto.

### Criterios de aceptación
- [x] Dado un PR con el check en rojo o sin terminar, cuando intento unirlo, entonces GitHub no lo permite.
- [x] Dado un PR con el check en verde, cuando lo uno, entonces GitHub lo permite.
- [x] Dado main, cuando intento hacer push directo, entonces GitHub lo rechaza, también para el admin. *(configurado; no se probó con un push real)*

### Plan
- Un ruleset para main, sin bypass, que exige PR y que el check de la 07a esté verde (se configura a mano en GitHub, después de que el check haya corrido una vez).
- Checklist de verificación con un PR rojo y uno verde, anotada en este documento.

### Verificación (2026-12-27, Randy)
- Ruleset `proteger-main`, activo, aplicado a la rama por defecto y sin bypass (tampoco para el admin). Reglas: PR obligatorio con 0 aprobaciones, check `verificar` obligatorio (de GitHub Actions), sin borrar la rama y sin force push.
- PR de prueba #8 (`randyman123-patch-1`, un cambio en el README): GitHub no dejaba unirlo mientras el check no estaba. Se cerró sin unir.
- PR #7 (07a) unido con el check en verde (commit `a48b122` en `main`).
- El push directo a `main` lo rechaza la regla de PR obligatorio. No se probó con un push real, para no arriesgar `main`, que está en producción.

### Fuera de alcance
- Revisores obligatorios y CODEOWNERS.

---

## 07c · Dependabot propone actualizaciones

Como dueño del repo, quiero que Dependabot abra PRs cuando hay actualizaciones o vulnerabilidades en las dependencias, para mantenerlas al día sin revisarlas a mano.

### Criterios de aceptación
- [x] Dada una dependencia con una vulnerabilidad conocida, cuando GitHub la detecta, entonces Dependabot abre un PR hacia main. *(2026-12-31: al activar las alertas abrió los PR #23 a #26, del frontend.)*
- [x] Dada una versión nueva de una dependencia del backend o de una GitHub Action, cuando llega la revisión semanal, entonces Dependabot abre un PR agrupado que pasa por el mismo check de la 07a.

### Plan
- Activar las alertas y las actualizaciones de seguridad en la configuración del repo (a mano).
- Un archivo de configuración de Dependabot con actualizaciones semanales de versión para el npm del backend y las GitHub Actions, agrupando minor/patch.

### Datos al revisar el plan (2026-12-27)
- Las alertas de Dependabot y las actualizaciones de seguridad estaban **apagadas** (la API respondía 404 y `enabled: false`). Se activan a mano en Settings → Code security: *Dependency graph*, *Dependabot alerts* y *Dependabot security updates*.
- Revisión los lunes a las 09:00 de Chile. Minor y patch van juntos en un PR por ecosistema (`backend-menores`, `actions-menores`); cada major va en su propio PR, para revisarlo aparte.
- El frontend queda en el archivo con `open-pull-requests-limit: 0`. Así se ve la decisión: sin actualizaciones de versión, y las de seguridad siguen funcionando.
- En los PRs de Dependabot, el CI corre sin secretos, y no necesita ninguno. Esos PRs solo cambian `package.json`/`package-lock.json` o el workflow, así que el paso de lint no tiene `.ts` que revisar y se salta. Lo que prueba el cambio son tsc y los e2e.
- Dependabot lee la configuración desde `main`, así que esto se verifica después de unir el PR.

### Verificación (después de unir)
- [x] Settings → Code security: las tres opciones activadas. *(2026-12-31: las activó Randy; la API de GitHub confirma alertas y actualizaciones de seguridad encendidas.)*
- [ ] Insights → Dependency graph → Dependabot: aparecen `npm /`, `github-actions /` y `npm /frontend`, sin errores de configuración ("Check for updates" lanza la revisión sin esperar al lunes).
- [x] Llega al menos un PR de Dependabot hacia `main` con el check `verificar`, y el ruleset no deja unirlo hasta que pase. *(PR #10, #11 y #21 unidos en verde; #12 a #16 y #19 quedaron bloqueados con el check en rojo y se cerraron.)*
- [x] Security → Dependabot alerts: si hay alertas con arreglo disponible, Dependabot abre su PR de seguridad. *(2026-12-31: 133 alertas abiertas, 89 del frontend y 44 del backend. Abrió 4 PR, todos del frontend; para las del backend todavía no hay ninguno.)*

### Fuera de alcance
- Unir PRs de Dependabot de forma automática.
- Actualizaciones de versión del frontend (solo seguridad).

---

## 07d · Permitir que los tests se conecten a MySQL sin TLS con mysql2 3.26+

Como desarrollador, quiero que el backend local y los e2e puedan conectarse al MySQL de Docker con mysql2 3.26 o superior, para recibir sus arreglos de seguridad sin bajar la seguridad de producción.

### Contexto (2026-12-31)
- El PR #19 de Dependabot sube mysql2 de 3.17.1 a 3.27.0 y los 160 e2e fallan. Desde la 3.26.0, mysql2 no le pide la clave pública al servidor si la conexión no usa TLS, salvo con `allowPublicKeyRetrieval: true`.
- El MySQL de Docker y el de CI se usan sin TLS (`DB_SSL=false`). Render usa TLS con TiDB (`DB_SSL=true`), así que no necesita esta opción.
- El riesgo de activarla: sin TLS, alguien en medio de la red podría entregar su propia clave y obtener la contraseña de la base. En `localhost` se acepta; en producción, no.

### Criterios de aceptación
- [x] Dado que `DB_PERMITIR_CLAVE_PUBLICA` no está definida, cuando el backend arma la conexión, entonces no incluye `allowPublicKeyRetrieval` (igual que hoy).
- [x] Dado `DB_PERMITIR_CLAVE_PUBLICA=true` y sin `DB_SSL=true`, cuando el backend arma la conexión, entonces incluye `allowPublicKeyRetrieval: true`.
- [x] Dado un valor distinto del texto exacto `true` (`TRUE`, `1`, `false`, vacío), cuando el backend arma la conexión, entonces no la incluye.
- [x] Dado `DB_SSL=true`, cuando el backend arma la conexión, entonces no la incluye, aunque `DB_PERMITIR_CLAVE_PUBLICA` sea `true`, y sigue pidiendo TLS con certificado válido.
- [x] Dado mysql2 3.26 o superior y un MySQL sin TLS recién reiniciado, cuando corro `test:e2e` y `test:e2e:utc`, entonces la preparación de la base (`test/global-setup-e2e.ts`) y la app se conectan, y pasan todos los tests.
- [x] Dado un PR con mysql2 3.26 o superior, cuando corre el CI, entonces `verificar` queda en verde, sin secretos nuevos. *(PR #20, 2026-12-31: 160 + 3 tests.)*

### Plan
1. `src/opciones-base-datos.ts`: leer la variable, con tests unitarios primero (`src/opciones-base-datos.spec.ts`). TypeORM no conoce esta opción, así que se le pasa a mysql2 dentro de `extra`.
2. Subir mysql2 a `^3.27.0` en esta misma rama. En la 3.17.1 la opción no existe: solo deja un aviso en el log por cada conexión, y no está en sus tipos. Sin subirla, los e2e no pueden mostrar el rojo real.
3. `test/e2e-env.ts`: fijar `DB_PERMITIR_CLAVE_PUBLICA` en `true`, junto a `DB_SSL`. Vale para los e2e en local y en CI.
4. `test/global-setup-e2e.ts`: abre su propia conexión como root, sin pasar por `crearOpcionesBaseDatos`, así que también necesita la opción, leída de la misma variable.
5. `.github/workflows/ci.yml`: un comentario que explique que el MySQL de servicio no usa TLS y que la variable la fija `test/e2e-env.ts`. Declararla en el workflow no tendría efecto, porque `test/e2e-env.ts` pisa lo que venga de fuera.
6. Documentarla en `.env.example` (`true` para el MySQL de Docker, nunca en Render) y en `CLAUDE.md`.

### Ojo al probar
- MySQL recuerda en memoria a los usuarios que ya entraron (caché de `caching_sha2_password`) y a esos no les pide la clave pública. Por eso los e2e pueden pasar en local aunque falte la opción. Para ver el rojo y el verde de verdad, hay que reiniciar antes el MySQL de Docker.
- Lo mismo puede tapar un olvido en `test/global-setup-e2e.ts` en CI: el chequeo de salud del MySQL de servicio ya entra como root antes de los tests.

### Resultado (2026-12-31, en local)
- Unitarios de `src/opciones-base-datos.spec.ts`: 11 de 11. El criterio 1 lo cubre el test que ya existía ("sin DB_SSL, arma la conexión como hoy y sin ssl").
- Con MySQL recién reiniciado: `test:e2e` 160 de 160 y `test:e2e:utc` 3 de 3.
- Rojos reales: sin la opción, `test/global-setup-e2e.ts` no conecta. Con la opción solo ahí y no en la app, `test/app.e2e-spec.ts` falla con el mismo error. Hacen falta las dos.

### Verificación (después de unir, 2026-12-31, Randy)
- [x] El `.env` local tiene `DB_PERMITIR_CLAVE_PUBLICA=true` y el backend local funciona.
- [x] En Render, la variable **no** está definida y `DB_SSL` sigue en `true` (confirmado por Randy en el panel).
- [x] Render conecta a TiDB con mysql2 3.27.0 (los e2e no prueban la conexión con TLS).
- [x] Las demás actualizaciones pasan `verificar`: Dependabot cerró el PR #19 y lo reemplazó por el #21 (24 actualizaciones), unido en verde con 160 + 3 tests.
- [x] Demo probada en producción después del #21: login; en Mis archivos, subir, borrar y rechazo de un `.txt`; reserva y pastillero.

### Fuera de alcance
- Usar TLS en el MySQL de Docker o de CI.
- Las otras 24 actualizaciones del PR #19.
- Probar la conexión con TLS en los e2e.

---

## Backlog
- Frontend en CI (build + lint), para que los PRs de Dependabot del frontend también se prueben.
- **Migrar a NestJS 12 y TypeScript 7 (Jest con ESM)** (historia aparte, sin número; anotada el 2026-12-30, al revisar los PR #12 a #16 de Dependabot). Como desarrollador, quiero subir NestJS y TypeScript a sus versiones mayores nuevas en un solo cambio planificado, para seguir recibiendo mejoras sin romper el backend.
  - Los paquetes `@nestjs/*` tienen que subir juntos: por separado, `npm ci` falla porque unos piden la 11 y otros la 12 (PR #14 y #15).
  - NestJS 12 viene en formato ESM y Jest, como está configurado, no lo carga: las 25 suites e2e fallan antes de correr un test (PR #12 y #16). Primero hay que adaptar Jest a ESM.
  - `ts-loader` 10 exige TypeScript 7.1.2 o superior, y hoy se usa la 5.9 (PR #13). Antes, revisar que `@nestjs/cli`, `ts-jest` y `typescript-eslint` acepten TypeScript 7.
  - Mientras tanto, `.github/dependabot.yml` ignora las versiones mayores de `@nestjs/*` y `ts-loader`, y `@nestjs/mapped-types` queda en `^2.1.0` (antes `*`, que dejaba entrar la 12). Al empezar la migración, quitar esas reglas.
- **El test de agenda-renovación puede fallar por tiempo con el equipo cargado** (anotado el 2026-12-31). Falló una vez en local: "con la agenda demo solo hasta mañana, al arrancar cada médico demo queda con 12 horarios por día..." (`test/agenda-renovacion.e2e-spec.ts`) superó su límite de 60 segundos. El equipo tenía una carga cercana a 15 y la suite tardó 318 segundos en vez de unos 100. Al bajar la carga, sin cambiar nada, pasó el archivo solo (15 de 15) y la suite completa (160 de 160). En CI no ha pasado. Si se repite con el equipo tranquilo, revisar qué parte del test es lenta antes de subir el límite.
- **Migrar a typeorm 1.x** (historia aparte, sin número; anotada el 2026-12-31, al revisar el PR #39 de Dependabot). Como desarrollador, quiero pasar de typeorm 0.3 a la 1.x en un cambio planificado, para seguir recibiendo mejoras sin romper reservas ni la agenda.
  - No es urgente por seguridad: la 0.3.31 ya corrige las tres alertas abiertas (dos de `typeorm` y la de `uuid`, que llega por typeorm). Conviene subir primero a la 0.3.31, en un cambio aparte.
  - El PR #39 sube a la 1.1.4 y falla en tsc: `Repository.exist()` ya no existe y se usa en `bloques-horarios.service.ts` y `centros-medicos.service.ts`. El reemplazo es `exists()`.
  - Como el CI se detuvo en tsc, los e2e no han corrido con la 1.x: puede haber más cambios. Antes, leer la guía de migración de typeorm.
  - Revisar con cuidado: las transacciones y el bloqueo pesimista de reservas (no tocar esa lógica sin un test que la cubra), `synchronize: true` contra TiDB (ver qué cambios haría en el esquema) y las fechas en UTC (`timezone: 'Z'`).
