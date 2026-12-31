# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

MediAlert is a portfolio/demo medical booking platform. Code, identifiers, commit messages and docs are in **Spanish** — keep new names in Spanish to match (`reservas`, `bloques-horarios`, `pastillero`…).

The repo holds two apps: the NestJS backend at the root (`src/`) and a React + Vite SPA in `frontend/` with its own `package.json`. (README/TESTING.md paths like `medialert-backend/` refer to an older local layout; both now live in this repo.)

## Commands

Backend (repo root):

```bash
docker compose up -d          # MySQL 8 on :3307 + LocalStack (S3 only) on :4566
npm run start:dev             # API on :3000; Swagger at /api only with SWAGGER_ENABLED=true
npm run build                 # nest build -> dist/ (uses tsconfig.build.json)
npx eslint "src/**/*.ts"      # lint without writing; `npm run lint` runs with --fix
npm test                      # jest, rootDir=src, *.spec.ts
npx jest src/reservas/reservas.service.spec.ts   # single file
npx jest -t "nombre del test"                    # single test by name
npm run test:e2e              # TZ=America/Santiago + test/jest-e2e.json; boots full AppModule against MySQL (needs docker compose up)
npm run test:e2e:utc          # TZ=UTC + test/jest-e2e-utc.json; runs only test/hora-chile-utc.e2e-spec.ts
```

E2E setup: `test/e2e-env.ts` forces all env vars (DB `medialert_test`, fake `AWS_*`, mock providers, temp `STORAGE_BASE_DIR`) over `.env`, so the e2e never touches the dev DB or real services. Except `TZ`: Jest gives each test file a copy of `process.env`, so setting `TZ` there (or in a test) does not change the process time zone. The npm scripts set it when launching Jest, so run the e2e through them. `test/hora-chile-utc.e2e-spec.ts` fails if the process is not in UTC, and the main config ignores it. `test/global-setup-e2e.ts` drops and recreates `medialert_test` as MySQL root (`rootpass` from docker-compose, override with `E2E_DB_ROOT_PASS`) and refuses any DB name not ending in `_test`. LocalStack is not needed. Every e2e spec must `app.close()` in `afterAll`, or Jest hangs on the open MySQL pool and the `@Cron` scheduler.

Frontend (`cd frontend`):

```bash
npm run dev      # Vite on :5173
npm run build    # tsc -b && vite build
npm run lint
```

Type-check the backend with `npx tsc -p tsconfig.build.json --noEmit`; the root `tsconfig.json` does not exclude `frontend/` and fails on frontend files.

## CI

`.github/workflows/ci.yml` (story 07) runs on every PR to `main` and every push to `main`. It is one job, `verificar`, on Node from `.nvmrc` (26, same as Render), with a MySQL 8 service on :3307 that uses the docker-compose credentials, so it needs no secrets. Steps: `npm ci` → tsc (`tsconfig.build.json`) → eslint on the `src/`/`test/` `.ts` files changed versus `main` (or since the previous push on `main`) → `test:e2e` → `test:e2e:utc`. When a check is red, open the run and look at the first failed step. The lint step lists the files it checked. The rule is: if you touch a file that still has old lint errors, fix them in the same change (`npx eslint <file>` locally). Unit tests (`npm test`) and the frontend are not in CI.

Known state (see `docs/auditoria.md`): most backend `*.spec.ts` are unmodified `nest g` stubs without mocks and fail; the e2e pass (160 tests in `test:e2e` + 3 in `test:e2e:utc`, also in CI); there are no frontend tests.

## Environment

Copy `.env.example` → `.env` (root) and `frontend/.env.example` → `frontend/.env`. Notes:
- If `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` or `AWS_S3_BUCKET` is missing, `S3Service` stays disabled (warning in the log) and `/s3/*` responds 503; the rest of the API works. `AWS_ENDPOINT=http://localhost:4566` points at LocalStack; `localstack/init/01-create-s3.sh` creates the bucket on container start.
- Empty DB bootstrap: **first** set `SEED_ADMIN_CONTRASENA` and `SEED_RECEPCION_CONTRASENA` (without them the seed skips ADMIN/RECEPCION and you end up with no ADMIN), then set `SEED_BOOTSTRAP_ENABLED=true`, call `POST /seed/bootstrap` (public), and set it back to `false`. Afterwards use `POST /seed/base` (ADMIN). Both routes run the same `SeedService.ejecutarSeedBase()`, which only creates what is missing. Demo users: `admin@` / `recepcion@medialert.cl` with the configured passwords; `paciente@medialert.cl` / `demo-medialert` (public on purpose). See `docs/historias/04-seguridad-demo.md` (04a).
- `DB_PERMITIR_CLAVE_PUBLICA=true` (exact text; off when unset) sets mysql2's `allowPublicKeyRetrieval`, which mysql2 3.26+ needs to log in to a MySQL without TLS (local Docker, CI). Never set it on Render; with `DB_SSL=true` it is ignored. `test/e2e-env.ts` sets it for the e2e. MySQL caches successful logins, so to test a change here run `docker compose restart mysql` first, or a missing option can go unnoticed. See `docs/historias/07-ci-github-actions.md` (07d).
- Swagger (`/api`, `/api-json`, `/api-yaml`) is mounted in `configurarApp` (`configurarSwagger`) only when `SWAGGER_ENABLED` is exactly `true`; otherwise those routes return 404. Off by default and not set on Render; `.env.example` has `false`.
- `VITE_API_URL` is baked in at build time (defaults to `http://localhost:3000`).
- TypeORM uses `synchronize: true` with `autoLoadEntities` — entity changes alter the schema directly; there are no migrations.

## Architecture

**Auth is hand-rolled, and guards are global.** `autenticacion` signs JWTs with `jsonwebtoken` (`sub` = usuario id, `rol`), not `@nestjs/jwt`/Passport. `JwtGuard` puts `{ id, rol }` on `req.usuario` and rejects with 401 any token whose `rol` is not a `RolUsuario` value (case-sensitive; it does not check the user against the DB); `RolesGuard` checks `@Roles(...)`; `@Public()` skips both. Both are registered as global `APP_GUARD` (JwtGuard first): every route requires a session and a declared `@Roles(...)` unless marked `@Public()`; a route without `@Roles` returns 403. Put `@Public()` on each route, not on the controller class, so new routes in that controller stay protected. The per-controller `@UseGuards(JwtGuard, RolesGuard)` left over are redundant (pending cleanup). Roles: `ADMIN`, `RECEPCION`, `MEDICO` (not used by any guard), `PACIENTE`.

**Login rate limit.** `POST /autenticacion/login` allows 5 attempts per minute per IP (successful ones count too), then responds 429. `ThrottlerGuard` is applied only to that route; the counter lives in memory, so each e2e app starts at zero and may do at most 5 logins per IP. `TRUST_PROXY_SALTOS` (read in `configurar-app.ts`) is the number of proxies in front of the app, used to get the real client IP from `X-Forwarded-For`; missing or invalid means 0 (trust none). In production it must match Render's proxies (still to be measured), or different users may share the limit.

**Usuario vs Paciente.** Login identity is `Usuario`; patient-facing data hangs off `Paciente`, linked to the user at registration. Patient endpoints resolve the `Paciente` from `req.usuario.id`, and ownership checks (e.g. can't cancel another patient's reserva) depend on that mapping.

**Booking model.** `BloqueHorario` rows (per médico, with a `ModalidadAtencion` — presencial vs telemedicina, `src/common/enums`) are the bookable slots. `reservas.service.ts` creates/cancels inside `dataSource.transaction` with `pessimistic_write` locks on the block, flipping string states (`'DISPONIBLE'`/`'RESERVADO'`, `'CANCELADA'`). `telemedicina` reuses `ReservasModule` for remote-modality blocks and adds video rooms.

**Events → auditoría.** Services emit domain events via `EventEmitter2` (`reserva.creada`, `reserva.cancelada`, `archivo.subido`, `archivo.eliminado`, `pastillero.recordatorio-generado`); `auditoria/auditoria.listener.ts` persists them to `RegistroAuditoria`. New auditable actions should emit an event, not write audit rows directly.

**Pluggable providers via config-driven factories.** `notificaciones` binds `WHATSAPP_PROVIDER` to mock/Twilio/Meta from `WHATSAPP_PROVIDER`; `telemedicina` binds `TELEMEDICINA_VIDEO_PROVIDER` to mock/Daily from `TELEMEDICINA_VIDEO_PROVIDER`. Default is `mock`; add new providers by implementing the interface and extending the factory.

**Scheduler.** `pastillero-recordatorios.scheduler.ts` runs `@Cron(EVERY_MINUTE)` in the web process to generate medication reminders and send them through `NotificationService`.

**Two file storages.** `mis-archivos` (patient clinical files) stores on **local disk** via multer `diskStorage` under `STORAGE_BASE_DIR/usuario-{id}/{categoria}/`. `aws/` is a separate staff-only S3 CRUD (`/s3/*`) against LocalStack; it is not wired into `mis-archivos`. The S3 migration of `mis-archivos` (plus SQS/Lambda) lives unmerged on `wip/mis-archivos-s3`.

Global `ValidationPipe` uses `whitelist + forbidNonWhitelisted + transform`, so every request field needs a DTO with class-validator decorators. CORS allows localhost origins plus `CORS_ORIGINS`, `RENDER_EXTERNAL_URL` and `BACKEND_PUBLIC_URL`.

**Frontend.** `services/api.ts` is a shared axios instance that adds the JWT from `localStorage` (`token.service.ts`). One `*.service.ts` per backend module; `AuthContext` + `ProtectedRoute` gate routes; pages show different views by role. Deploy targets: Vercel (`vercel.json`, `public/_redirects` SPA rewrites) for the frontend, Render + TiDB (MySQL-compatible) for the backend. The old Railway DB no longer exists; the TiDB one starts empty.

## Reference docs

- `TESTING.md` — manual end-to-end test walkthrough (bootstrap → login → reservas → telemedicina → archivos → pastillero).
- `docs/auditoria.md` — technical audit (2026-12-03): auth gaps, deploy risks and a phased roadmap. Check it before security or infra work.

## Cómo trabajar conmigo
- Estoy aprendiendo TDD. Explica en simple y en español.
- Ciclo de /pair:
  1. Rojo: escribe un solo test, ejecútalo, muéstrame que falla y por qué. Detente para que yo haga commit del test.
  2. Verde: cuando diga "sigue", escribe el código mínimo para que pase. Detente.
  3. Explica en simple qué prueba el test y qué hace el código.
  4. Refactor: propón mejoras si las ves, pero no las apliques sin mi aprobación.
- Nunca modifiques un test para que pase. Si crees que un test está mal, dímelo y espera.
- Nunca hagas commit ni push. Git solo para leer (status, diff, log).
- Pregunta antes de instalar dependencias.
- En los comandos usa rutas absolutas (/Users/randyvilchesmella/desa/Medialert).
- Nunca trabajes en main: el proyecto está desplegado en producción.
- Nunca muestres ni edites valores de .env ni secretos.
- No cambies la lógica de bloqueo pesimista de reservas sin un test que la cubra.
