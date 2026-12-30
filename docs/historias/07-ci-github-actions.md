# 07 · Integración continua con GitHub Actions

> Estado: **en curso** (aprobada el 2026-12-27; 07a y 07b terminadas el 2026-12-27). Orden 07a → 07b → 07c. Ramas: `chore/ci-github-actions` (07a, PR #7) y `chore/dependabot` (07b y 07c).
> Decisiones (2026-12-27): Node 26, como Render, fijado en un `.nvmrc` que el workflow lee con `node-version-file`. Lint de los archivos cambiados con la opción (a): quien toca un archivo con errores de lint antiguos los arregla en ese cambio. Antes, en un commit aparte, `eslint --fix` solo para los errores de formato. El ruleset de `main` no tiene bypass (tampoco para el admin) y bloquea el push directo. Dependabot: actualizaciones de seguridad para todo, más actualizaciones semanales de versión, agrupadas, para el npm del backend y para las GitHub Actions. El frontend solo recibe las de seguridad, porque CI no lo revisa. Se acepta la sección de CI en `CLAUDE.md`. El frontend en CI va al backlog.
> Contexto: el repo es público, así que los rulesets y Actions son gratis. `main` no tenía protección. Los e2e fijan MySQL en `localhost:3307` con las credenciales de `docker-compose.yml`, así que un MySQL de servicio con esos mismos datos no necesita secretos. Al aprobarla, `test/` pasaba el lint, pero 26 archivos de `src/` tenían 69 errores y 5 avisos. `npm test` (unitarios) falla por los stubs de `nest g`.

## División

- **07a · El check de CI corre en cada PR y en cada push a main** (workflow + `.nvmrc` + sección en `CLAUDE.md`; ✅ terminada el 2026-12-27, PR #7).
- **07b · No se puede unir a main si el check falla** (ruleset, configurado a mano en GitHub + checklist; ✅ terminada el 2026-12-27).
- **07c · Dependabot propone actualizaciones** (configuración + ajustes del repo; configuración lista el 2026-12-27, falta verificar tras unir).

---

## 07a · El check de CI corre en cada PR y en cada push a main

Como desarrollador, quiero que cada PR y cada push a main corran el chequeo de tipos, el lint de lo cambiado y las dos suites e2e, para saber que algo se rompió antes de unirlo.

### Criterios de aceptación
- [ ] Dado un PR hacia main, cuando lo abro o le subo commits, entonces el PR muestra un check que corre tsc, el lint de los archivos cambiados, los e2e en America/Santiago y los e2e en UTC, y queda verde si todo pasa.
- [ ] Dado un cambio que rompe cualquiera de esos cuatro pasos, cuando corre el check, entonces queda rojo y el log muestra qué paso falló.
- [ ] Dado que el check corre, entonces no usa secretos del repo ni servicios externos (solo un MySQL desechable), y funciona igual en un PR de Dependabot.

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
- [ ] Dada una dependencia con una vulnerabilidad conocida, cuando GitHub la detecta, entonces Dependabot abre un PR hacia main.
- [ ] Dada una versión nueva de una dependencia del backend o de una GitHub Action, cuando llega la revisión semanal, entonces Dependabot abre un PR agrupado que pasa por el mismo check de la 07a.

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
- [ ] Settings → Code security: las tres opciones activadas.
- [ ] Insights → Dependency graph → Dependabot: aparecen `npm /`, `github-actions /` y `npm /frontend`, sin errores de configuración ("Check for updates" lanza la revisión sin esperar al lunes).
- [ ] Llega al menos un PR de Dependabot hacia `main` con el check `verificar`, y el ruleset no deja unirlo hasta que pase.
- [ ] Security → Dependabot alerts: si hay alertas con arreglo disponible, Dependabot abre su PR de seguridad.

### Fuera de alcance
- Unir PRs de Dependabot de forma automática.
- Actualizaciones de versión del frontend (solo seguridad).

---

## Backlog
- Frontend en CI (build + lint), para que los PRs de Dependabot del frontend también se prueben.
- **Migrar a NestJS 12 y TypeScript 7 (Jest con ESM)** (historia aparte, sin número; anotada el 2026-12-30, al revisar los PR #12 a #16 de Dependabot). Como desarrollador, quiero subir NestJS y TypeScript a sus versiones mayores nuevas en un solo cambio planificado, para seguir recibiendo mejoras sin romper el backend.
  - Los paquetes `@nestjs/*` tienen que subir juntos: por separado, `npm ci` falla porque unos piden la 11 y otros la 12 (PR #14 y #15).
  - NestJS 12 viene en formato ESM y Jest, como está configurado, no lo carga: las 25 suites e2e fallan antes de correr un test (PR #12 y #16). Primero hay que adaptar Jest a ESM.
  - `ts-loader` 10 exige TypeScript 7.1.2 o superior, y hoy se usa la 5.9 (PR #13). Antes, revisar que `@nestjs/cli`, `ts-jest` y `typescript-eslint` acepten TypeScript 7.
  - Mientras tanto, `.github/dependabot.yml` ignora las versiones mayores de `@nestjs/*` y `ts-loader`, y `@nestjs/mapped-types` queda en `^2.1.0` (antes `*`, que dejaba entrar la 12). Al empezar la migración, quitar esas reglas.
