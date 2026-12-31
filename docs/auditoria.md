# MediAlert: auditoría técnica (2026-12-03)

## 1. Mapa real de la arquitectura

**Backend (NestJS 11 + TypeORM + MySQL)**, módulos registrados en `src/app.module.ts`:

| Módulo | Qué hace | Protección real |
|---|---|---|
| `autenticacion` | registro/login, firma JWT (`jsonwebtoken` a mano, no `@nestjs/jwt`) | público (correcto) |
| `usuarios` | entidad + servicio; **controller vacío** | — |
| `pacientes` | listar / obtener paciente | ❌ **sin guard** |
| `centros-medicos` | CRUD | ❌ **sin guard (POST/PATCH/DELETE públicos)** |
| `especialidades`, `medicos` | catálogo + disponibilidad | GET públicos; POST/DELETE ADMIN/RECEPCION |
| `bloques-horarios` | agenda de bloques | POST protegido; ❌ **DELETE público** |
| `agenda` | agenda por médico/fecha | público |
| `reservas` | reserva presencial con `pessimistic_write` | JWT a nivel de clase; ❌ `GET /reservas` sin `@Roles` |
| `telemedicina` (+ `video/` mock/Daily) | reserva remota, salas | reservar = PACIENTE |
| `pastillero` (+ scheduler `@Cron` cada minuto) | medicamentos y recordatorios | PACIENTE |
| `notificaciones/whatsapp` | proveedores mock/Twilio/Meta | interno |
| `mis-archivos` | archivos clínicos en **disco local** (`multer diskStorage`) | PACIENTE / ADMIN / RECEPCION |
| `auditoria` | listener de eventos (`EventEmitter2`) → tabla MySQL | ADMIN/RECEPCION |
| `seed` | seed demo; `POST /seed/bootstrap` público si `SEED_BOOTSTRAP_ENABLED=true` | ver §2 |
| `aws` | `S3Service` + `S3Controller` (`/s3/*`) contra LocalStack | ADMIN/RECEPCION |

Los guards **no son globales** (no hay `APP_GUARD`): cada controller debe acordarse de `@UseGuards(JwtGuard, RolesGuard)`. Ahí se originan los huecos de la tabla.

**Frontend (React 19 + Vite 8 + axios + react-router 7)**: páginas por rol, JWT en `localStorage`, `VITE_API_URL`, `vercel.json` con rewrite SPA. Sin tests.

**Infra local**: `docker-compose.yml` levanta MySQL 8 (puerto 3307) y LocalStack 3.8.1 (solo S3) + `localstack/init/01-create-s3.sh`.

### Diferencias con la descripción
1. **Roles**: el enum tiene **4** (`ADMIN`, `RECEPCION`, `MEDICO`, `PACIENTE`). `MEDICO` no se usa en ningún guard del backend.
2. **"Módulo event-driven/serverless (S3, SQS, Lambda, SNS, DynamoDB)"**: **no está en `main`.** En `main` solo hay un CRUD S3 independiente para staff. `mis-archivos` sigue usando disco local. SQS/Lambda/SNS/DynamoDB existen únicamente en `wip/mis-archivos-s3`, sin mergear.
3. **"Control de acceso por roles con Guards"**: es parcial. Hay endpoints sensibles sin guard (ver §2).
4. **Bloqueo pesimista**: ✅ real en `reservas.service.ts` (crear y cancelar, dentro de `dataSource.transaction`).
5. **Seeds**: ✅ reales (`seed.service.ts`, 580 líneas). Solo para demo.
6. **Swagger**: ✅ en `/api`, ✅ ~~pero **expuesto también en producción**~~. **Resuelto en la historia 04d (2026-12-21):** Swagger (`/api`, `/api-json`, `/api-yaml`) solo se monta con `SWAGGER_ENABLED=true` exacto; sin la variable responde 404. Lo cubre `test/swagger-configurable.e2e-spec.ts`.
7. **Tests**: el README habla de pruebas, pero la suite falla (ver §4).

## 2. Seguridad

### Secretos y `.env`
- `.env` **está en `.gitignore`** (`.gitignore:39`; también cubre `frontend/.env`).
- **Nunca se subió al repo**: revisé el árbol de todos los commits de todas las ramas y ningún `.env` aparece. Solo se versionan `.env.example`, `frontend/.env.example` y `src/.env.example`. Este último está duplicado y sobra.
- **No hay claves de proveedores reales en el código** (busqué patrones AKIA, tokens, apiKey y passwords literales).
- Sí hay **credenciales de desarrollo en texto plano versionadas**:
  - `docker-compose.yml`: contraseñas de MySQL (root y app). Son aceptables para local, pero no las reutilices en Railway.
  - `seed.service.ts`: los usuarios demo ADMIN, RECEPCION y PACIENTE tienen contraseña fija y débil. **Si el seed se ejecutó en producción, existe un ADMIN con contraseña conocida públicamente.**
  - En `wip`: las Lambdas y `SqsService` usan `'test'` como fallback de credenciales.

### Autorización (lo más grave)
| Sev. | Hallazgo | Dónde |
|---|---|---|
| 🔴 Crítico | ✅ ~~`GET /pacientes` y `GET /pacientes/:id` son públicos y devuelven pacientes con su relación `usuario` (nombre, correo, etc.). Cualquiera puede extraer datos de salud/PII paginando.~~ **Resuelto en la historia 02a (2026-12-11):** las dos rutas exigen sesión (401 sin token) y rol de personal (403 para PACIENTE). | `src/pacientes/pacientes.controller.ts` |
| 🔴 Crítico | ✅ ~~`POST/PATCH/DELETE /centros-medicos` sin autenticación.~~ **Resuelto en la historia 02b (2026-12-11):** crear, modificar y borrar exigen sesión y rol ADMIN o RECEPCION (401 sin sesión, 403 para PACIENTE). | `src/centros-medicos/centros-medicos.controller.ts` |
| 🔴 Crítico | ✅ ~~`DELETE /bloques-horarios/:id` sin autenticación: cualquiera puede borrar la agenda.~~ **Resuelto en la historia 02b (2026-12-11):** exige sesión y rol ADMIN o RECEPCION (401 sin sesión, 403 para PACIENTE). | `src/bloques-horarios/bloques-horarios.controller.ts:80` |
| 🟠 Alto | ✅ ~~`GET /reservas` no tiene `@Roles`, así que **un PACIENTE ve todas las reservas** de todos los pacientes.~~ **Resuelto en la historia 02a (2026-12-11):** `GET /reservas` declara `@Roles(...ROLES_PERSONAL)`; un PACIENTE recibe 403. | `src/reservas/reservas.controller.ts:39` |
| 🟠 Alto | Contraseñas demo conocidas, más `POST /seed/bootstrap` público si el flag queda en `true` en Render. | `seed.controller.ts:33` |
| 🟡 Medio | ✅ ~~El PACIENTE puede enviar `linkTelemedicina` arbitrario en el DTO, lo que permite inyectar un link de phishing que verá el staff.~~ **Resuelto en la historia 04c (2026-12-19):** el DTO ya no acepta el campo (responde 400) y el link lo pone solo el sistema; lo cubre `test/telemedicina-link.e2e-spec.ts`. | `telemedicina/dto/crear-reserva-telemedicina.dto.ts:22` |
| 🟡 Medio | ✅ ~~Login sin rate limiting~~ ni bloqueo de cuenta; contraseña mínima de 6 caracteres. **En parte, resuelto en la historia 04b (2026-12-19):** el login permite 5 intentos por minuto por IP y después responde 429; lo cubre `test/login-limite-intentos.e2e-spec.ts`. Pendiente: medir los proxies en Render y configurar `TRUST_PROXY_SALTOS`. Siguen igual el bloqueo de cuenta y el mínimo de 6 caracteres (fuera de alcance de la 04). | `autenticacion` |
| 🟡 Medio | El JWT vive en `localStorage` (riesgo XSS), sin refresh ni revocación; `activo=false` no invalida tokens ya emitidos. | `frontend/src/services/token.service.ts` |
| 🟢 Bajo | ✅ ~~El rol del JWT se castea sin validarlo contra el enum.~~ **Resuelto en la historia 02d (2026-12-14):** `JwtGuard` rechaza con 401 un rol que no está en `RolUsuario`. | `jwt.guard.ts` |

### Validación de DTOs
- ✅ `ValidationPipe` global con `whitelist + forbidNonWhitelisted + transform`.
- ✅ ~~Varios controllers leen `@Query`/`@Param` como `string` y hacen `Number(...)` sin pipe (`agenda`, `bloques-horarios.listar`, `centros-medicos`).~~ Eso produce `NaN` en queries. Hay que usar `ParseIntPipe` o DTOs de query. **En parte, resuelto en las historias 03a y 03b (2026-12-15):** `centros-medicos` usa `ParseIntPipe` en `GET`, `PATCH` y `DELETE` (03a), y `bloques-horarios.listar` usa `ListarBloquesDto` (03b); **y en la 04f (2026-12-22):** `agenda` valida `medicoId` con `ParseIntPipe` (antes `medicoId=abc` daba 500 por `medicoId = NaN` en la consulta; ahora 400). Lo cubre `test/agenda-medico-id.e2e-spec.ts`.
- ✅ ~~`limite` de paginación: comprobar que `PaginacionDto` tenga `@Max`; si no, un cliente puede pedir `limite=100000`.~~ **Resuelto en la historia 03b (2026-12-15):** `PaginacionDto` ya tenía `@Max(100)`; los listados que no lo usaban (auditoría y bloques horarios) ahora tienen tope de 1 a 100 y responden 400 fuera de rango.
- Subida de archivos: el MIME se valida con el `mimetype` que declara el cliente, no con magic bytes. `S3Controller` no fija `limits.fileSize`.

### CORS / HTTP
- ✅ Usa una allowlist con `CORS_ORIGINS` y añade siempre los orígenes de localhost, **también en producción** (riesgo bajo, pero innecesario).
- ✅ ~~Un origen rechazado lanza `Error`, lo que produce un 500 en vez de un rechazo limpio.~~ **Resuelto en la historia 03c (2026-12-16):** un origen no permitido responde sin cabeceras CORS, no da 500 y deja un aviso en el log.
- ✅ ~~Falta `helmet` y `trust proxy` (Render está detrás de un proxy).~~ **Resuelto en las historias 04b (2026-12-19):** `trust proxy` con `TRUST_PROXY_SALTOS` (pendiente medir el valor en Render); **y 04e (2026-12-22):** `helmet` con su configuración por defecto, primero en `configurarApp` (antes de Swagger). Lo cubre `test/cabeceras-seguridad.e2e-spec.ts`.
- ✅ ~~Swagger público en producción.~~ **Resuelto en la historia 04d (2026-12-21):** Swagger (`/api`, `/api-json`, `/api-yaml`) solo se monta con `SWAGGER_ENABLED=true` exacto; sin la variable responde 404. Lo cubre `test/swagger-configurable.e2e-spec.ts`.

## 3. Calidad de código y deuda técnica
- **`synchronize: true` en todos los entornos, producción incluida** (`app.module.ts:37`). Es la deuda más peligrosa: un cambio de entidad puede borrar columnas en Railway. No hay migraciones.
- ✅ ~~Guards no globales, lo que obliga a recordar `@UseGuards` en cada controller (causa directa de §2).~~ **Resuelto en la historia 02c (2026-12-12):** `JwtGuard` y `RolesGuard` son `APP_GUARD` globales; las rutas exigen sesión salvo `@Public()` y responden 403 si no declaran `@Roles`.
- **Lint**: `eslint src` da **98 errores y 8 warnings** (la mayoría prettier y `require-await`). `npm run lint` usa `--fix` y no sirve para CI.
- **Typecheck**: el backend pasa con `tsconfig.build.json`. El `tsconfig.json` raíz no excluye `frontend/`, así que `tsc -p tsconfig.json` falla con errores del frontend. El frontend pasa `tsc` y `eslint`.
- Imports absolutos `from 'src/...'` mezclados con relativos (`reservas.service.ts`, `auditoria.listener.ts`, `bloques-horarios.module.ts`, `medicos.module.ts`). Funcionan gracias al rewrite de Nest CLI, pero son frágiles.
- Estados como strings mágicos (`'DISPONIBLE'`, `'RESERVADO'`, `'CANCELADA'`) en vez de enums.
- JWT implementado a mano en vez de con `@nestjs/jwt`/Passport (funciona, pero es código propio que mantener).
- `UsuariosController` vacío; `MEDICO` sin uso; `src/.env.example` duplicado; `medialert.zip` (9 bytes) versionado; `dist/` y `build/` sin versionar (✅).
- Mezcla de idiomas en nombres (`S3Service.uploadFile` frente a `MisArchivosService.subir`).
- El scheduler del pastillero corre `EVERY_MINUTE` en el proceso web.

## 4. Tests

| Comando | Resultado hoy |
|---|---|
| `npm test` (`jest`, `rootDir: src`) | ❌ **20 de 22 suites fallan** (18/20 tests). Solo pasan `app.controller.spec` y `usuarios.controller.spec`. |
| `npm run test:cov` | Statements **20.2%**, Lines 18.5%, Functions **2.7%** |
| `npm run test:e2e` | No ejecutado: arranca el `AppModule` completo, que requiere MySQL y las variables `AWS_*`. Solo prueba `GET /`. |
| Frontend | Sin script de test ni tests. |

**Causa**: los specs son los generados por `nest g` ("should be defined") y nunca se les añadieron mocks (`getRepositoryToken`, `ConfigService`, `DataSource`). No hay ningún test de lógica real.

**Qué falta, por prioridad**:
1. Arreglar o borrar los 20 specs vacíos.
2. Tests unitarios de `ReservasService` (bloque no disponible, modalidad incorrecta, cancelar reserva ajena).
3. Tests de `JwtGuard`/`RolesGuard`.
4. Un e2e de autorización que recorra todas las rutas y verifique 401/403. Este test habría detectado los huecos de §2.
5. Un test de concurrencia de reserva contra MySQL real (docker): dos reservas simultáneas del mismo bloque y que solo una gane.

## 5. Riesgos del despliegue (Vercel + Render + Railway)
> Nota (2026-12-19): la base de Railway ya no existe; la de producción será TiDB y parte vacía. Donde esta auditoría dice "Railway", léase la base de producción.

1. ✅ ~~🔴 **El arranque en Render depende de las variables AWS.** `AwsModule` ya está en `main`/`origin/main` y `S3Service` lanza un error en el constructor si faltan `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` o `AWS_S3_BUCKET`. Si Render despliega `main` automáticamente sin esas variables, **el backend no arranca**. Hay que revisarlo en el panel de Render; desde el repo no se puede confirmar.~~ **Resuelto en la historia 01 (2026-12-08):** si falta alguna variable AWS, `S3Service` queda desactivado con un aviso en el log y `/s3/*` responde 503; el backend arranca igual. Revisar las variables en el panel de Render quedó fuera de su alcance.
2. 🔴 `synchronize: true` contra la base MySQL de Railway (ver §3).
3. 🟠 **Archivos clínicos en disco efímero de Render.** `mis-archivos` en `main` guarda en `storage/`. Sin un disco persistente (`STORAGE_BASE_DIR`), los archivos se pierden en cada deploy o reinicio, mientras la base sigue apuntando a ellos.
4. 🟠 En el plan gratuito, Render duerme el servicio, así que el `@Cron` del pastillero no se ejecuta y los recordatorios no salen. Además hay cold starts de unos 30–50 s en la primera petición desde Vercel.
5. 🟠 Seed demo y ✅ ~~Swagger~~ en producción (ver §2). **Swagger resuelto en la historia 04d (2026-12-21):** apagado salvo `SWAGGER_ENABLED=true`. El seed demo se trató en la 04a.
6. 🟡 No hay pipeline de CI (no existe `.github/workflows`): se despliega sin pasar tests ni lint.
7. 🟡 Railway: confirmar backups y que la conexión use TLS. TypeORM no configura `ssl`.
8. 🟡 `VITE_API_URL` se fija en build time: si cambia la URL de Render, hay que volver a desplegar en Vercel.

## 6. Mejoras priorizadas (sin sobreingeniería)
1. ✅ ~~**Cerrar la autorización**: `JwtGuard` y `RolesGuard` como `APP_GUARD` globales, `@Public()` explícito en login, registro y catálogos GET, y roles en `pacientes`, `centros-medicos`, `bloques-horarios` DELETE y `GET /reservas`.~~ **Resuelto en las historias 02a, 02b y 02c (2026-12-11 y 2026-12-12):** guards globales, `@Public()` en las rutas públicas y roles en `pacientes`, `centros-medicos`, `DELETE /bloques-horarios` y `GET /reservas`.
2. **Verificar producción**: variables AWS en Render, `SEED_BOOTSTRAP_ENABLED=false` y cambiar o eliminar los usuarios demo si existen.
3. **`synchronize: false` en producción** y primera migración TypeORM generada del esquema actual.
4. ✅ ~~Quitar `linkTelemedicina` del DTO del paciente~~; ✅ ~~usar `ParseIntPipe` y DTOs de query~~; ✅ ~~`@Max` en `limite`~~. **En parte, resuelto en las historias 03a y 03b (2026-12-15):** `ParseIntPipe` en `centros-medicos`, DTOs de query en auditoría y bloques horarios, y tope de `limite`; **en la 04c (2026-12-19):** `linkTelemedicina` fuera del DTO del paciente; **y en la 04f (2026-12-22):** `ParseIntPipe` en `agenda`.
5. ✅ ~~`helmet`~~, ✅ ~~`@nestjs/throttler` en login~~, ✅ ~~Swagger solo fuera de producción~~, orígenes de localhost solo en desarrollo. **En parte, resuelto en las historias 04b (2026-12-19):** límite de intentos en el login con `@nestjs/throttler`; **04d (2026-12-21):** Swagger apagado por defecto (`SWAGGER_ENABLED`); **y 04e (2026-12-22):** cabeceras de seguridad con `helmet`. Pendiente: los orígenes de localhost solo en desarrollo.
6. Tests: arreglar los specs, un e2e de autorización y los unitarios de reservas.
7. CI mínimo con GitHub Actions: `lint` (sin `--fix`), `tsc`, `jest`.
8. ✅ ~~Hacer `AwsModule` tolerante: si falta la configuración, no romper el arranque y avisar con log, o cargarlo solo con un flag.~~ **Resuelto en la historia 01 (2026-12-08):** `S3Service` no rompe el arranque si falta la configuración; avisa en el log y `/s3/*` responde 503.
9. Limpieza: `medialert.zip`, `src/.env.example`, `UsuariosController` vacío, imports `src/`, enums de estado y excluir `frontend` en el `tsconfig` raíz.

## 7. Ruta recomendada por fases
- **Fase 0: estabilizar producción (horas).** Comprobar las variables de Render, el seed y las contraseñas demo, y ✅ ~~desactivar Swagger en producción~~ (historia 04d, 2026-12-21: apagado por defecto, Render no define `SWAGGER_ENABLED`). *Razón: hoy hay datos de pacientes expuestos y un posible deploy roto; nada más importa antes.*
- **Fase 1: autorización y validación (1–2 días).** Guards globales, roles, DTOs y pipes, `linkTelemedicina`. Incluye el e2e de autorización. *Razón: es el agujero de seguridad real y el test evita regresiones.*
- **Fase 2: base de calidad (2–3 días).** Arreglar specs, tests de reservas y guards, lint limpio y CI. *Razón: sin red de seguridad, cualquier refactor posterior (migraciones, S3) es arriesgado.*
- **Fase 3: datos (1–2 días).** Migraciones y `synchronize: false`. *Razón: hay que hacerlo antes de cambiar entidades para S3 o SQS, o el próximo cambio de esquema puede dañar Railway.*
- **Fase 4: almacenamiento de archivos (2–4 días).** Mergear la parte S3 de `wip` (mis-archivos → S3, `memoryStorage`, fallback legado), corregida según §8, con un bucket S3 real o compatible en producción. *Razón: soluciona la pérdida de archivos en el disco efímero de Render; es el valor real para el usuario.*
- **Fase 5: event-driven (opcional, portafolio).** SQS → Lambda → DynamoDB/SNS, primero solo en LocalStack y documentado como demo. *Razón: aporta al portafolio, pero no lo necesita la app en producción; mantenerlo desacoplado evita romper el core.*

## 8. Rama `wip/mis-archivos-s3` (1 commit, `611545b`, +1461/−211, 27 archivos)

**Qué hace**
- `mis-archivos` pasa de disco a S3: `memoryStorage`, clave `pacientes/{id}/{uuid}-{nombre}`, fallback de lectura y borrado para archivos locales antiguos, y rollback del objeto S3 si falla el guardado en la base.
- `S3Controller` sale de `AwsModule` (bien: se reduce superficie), pero el archivo `s3.controller.ts` queda huérfano.
- `SqsService` publica `ARCHIVO_CLINICO_SUBIDO` tras subir el archivo (si falla, solo registra un warning). `SqsConsumerService` queda como polling desactivado por flag.
- Lambdas `procesar-archivo` (SQS → DynamoDB + SNS, con `batchItemFailures`) y `consultar-auditoria` (API Gateway → DynamoDB).
- Scripts de LocalStack para SQS, DLQ, IAM, DynamoDB, CloudWatch alarm, SNS y API Gateway, y scripts de deploy de las Lambdas.
- Un contenedor `mysql-rds-sim` (simulación educativa de RDS) y `enableShutdownHooks()`.

**Estado**: WIP sin tests, sin mergear y no probado en producción.

**Riesgos y bugs detectados**
1. 🔴 **Desajuste de tipos SQS → DynamoDB**: `archivoId` y `pacienteId` se envían como `number` (ids de MySQL), mientras la interfaz los declara `string` y la Lambda escribe `{ S: mensaje.archivoId }`. DynamoDB rechazará el `PutItem`, así que cada mensaje acabará en reintentos y en la DLQ. Hay que convertirlos con `String(...)` en el productor o validar en la Lambda. *(Deducido del código; conviene confirmarlo en LocalStack.)*
2. 🟠 Las Lambdas pasan `accessKeyId/secretAccessKey` explícitos sin `sessionToken`. En AWS real, dentro de Lambda, eso rompe las credenciales temporales del rol. Hay que usar la cadena por defecto del SDK. Además, las Lambdas usan `AWS_ENDPOINT_URL` y la app usa `AWS_ENDPOINT` (inconsistente).
3. 🟠 La subida ahora necesita S3 operativo. En Render, sin bucket real, **se rompe la subida de archivos**. Hace falta un plan de despliegue (bucket real con IAM mínimo) antes de mergear.
4. 🟠 Los archivos existentes en disco no se migran a S3; el fallback de lectura depende de que el disco siga ahí.
5. 🟡 El buffer en memoria de hasta 10 MB por petición está bien, pero sin límite de concurrencia puede presionar la RAM en Render.
6. 🟡 La publicación en SQS después del commit en la base no es atómica (sin outbox). Si se pierde el mensaje, solo queda un warning. Para una demo es aceptable, pero hay que documentarlo.
7. 🟡 Mucho alcance en un solo commit (RDS-sim, API Gateway, CloudWatch). Conviene dividirlo en: (a) mis-archivos→S3, que es mergeable; (b) pipeline event-driven, que es la demo.
8. 🟢 `SqsConsumerService` es código muerto; `s3.controller.ts` está huérfano; sobran 355 líneas en `package-lock`.

**Recomendación**: hacer cherry-pick solo de la parte de S3 de `mis-archivos` en la Fase 4 (con los arreglos 2 y 3), y dejar SQS/Lambda/SNS/DynamoDB en una rama de demo hasta la Fase 5, con el bug 1 corregido.

## Pendientes del code review

Hallazgos del code review de la historia 02b (2026-12-12, rama `fix/demo-segura`), fuera de su alcance:

1. ✅ ~~🟡 **Borrar un centro médico con médicos da 500.** `CentrosMedicosService.eliminar` llama a `repo.remove` sin revisar si hay médicos que apuntan al centro. MySQL rechaza el borrado por la clave foránea, TypeORM lanza `QueryFailedError` y la API responde 500 Internal Server Error. Ya pasaba antes, pero desde la 02b el borrado es una acción del personal. Arreglo propuesto: comprobar si el centro tiene médicos y lanzar `ConflictException` (409), como hace `BloquesHorariosService.remove` con las reservas. El e2e de la 02b no lo cubre porque borra un centro sin médicos; hace falta una historia con su propio test.~~ **Resuelto en la historia 03a (2026-12-15):** `CentrosMedicosService.eliminar` revisa primero si el centro tiene médicos y, si los tiene, responde 409 ("El centro médico tiene médicos asociados y no se puede eliminar"); lo cubre `test/centros-medicos-errores.e2e-spec.ts`.
2. 🟢 **`STORAGE_BASE_DIR` del e2e sin limpiar.** `test/e2e-env.ts` usa la carpeta fija `os.tmpdir()/medialert-e2e-storage`, que nadie crea de nuevo ni borra. Hoy no afecta a nada (ningún e2e sube archivos), pero un test futuro de `mis-archivos` vería archivos de corridas anteriores. Arreglo propuesto: una carpeta única por corrida (`mkdtemp`) o borrarla en `globalSetup`. **Actualizado el 2026-12-23 (05f/05g, los primeros e2e que suben archivos):** además, `STORAGE_BASE_DIR` con una ruta absoluta no funciona. `mis-archivos.storage.ts:20` y `mis-archivos.service.ts` arman la ruta con `join(process.cwd(), STORAGE_BASE_DIR)`, y `join` no respeta una ruta absoluta: la carpeta temporal del e2e (`/var/folders/…`) termina dentro del repo, en `var/folders/…`. Hoy deja una carpeta `var/` sin seguimiento en la raíz del repo después de correr los e2e. En Render no afecta (no define `STORAGE_BASE_DIR`). Arreglo propuesto: `resolve(process.cwd(), STORAGE_BASE_DIR)`, que sí respeta las rutas absolutas, con un test; y agregar `var/` al `.gitignore` o arreglar esto antes.

Hallazgos del code review de la rama `fix/demo-segura` tras la historia 02c (2026-12-12). Ninguno lo introdujo la rama: son problemas previos en rutas que la rama tocó, más detalles menores.

**Problemas previos**

1. ✅ ~~🟡 **Borrar un centro médico con médicos da 500.** Es el mismo hallazgo 1 de la lista anterior: sigue pendiente. `DELETE /centros-medicos/:id` sobre un centro con algún `Medico` choca con la clave foránea y responde 500 en vez de 409.~~ **Resuelto en la historia 03a (2026-12-15):** ver el hallazgo 1 de la lista anterior.
2. ✅ ~~🟡 **`/centros-medicos/:id` no valida el id.** `GET`, `PATCH` y `DELETE` convierten el id con `Number(id)` (`centros-medicos.controller.ts`, líneas 42, 50 y 58) en vez de usar `ParseIntPipe`. Con `/centros-medicos/abc` llega `NaN` a la consulta y la API responde 404 o un error de base de datos en vez de 400. Arreglo propuesto: `@Param('id', ParseIntPipe) id: number`, como en los demás controladores.~~ **Resuelto en la historia 03a (2026-12-15):** `GET`, `PATCH` y `DELETE` usan `ParseIntPipe`; `/centros-medicos/abc` responde 400.
3. ✅ ~~🟡 **`GET /auditoria?limit=` sin límites.** `auditoria.controller.ts` (línea 19) acepta cualquier número y lo pasa a `take`. Con `limit=10000000` carga toda la tabla en memoria; con un valor negativo el comportamiento de TypeORM no está claro. Arreglo propuesto: acotarlo entre 1 y 200, o un DTO de query con `@Min`/`@Max` (ver §6, punto 4).~~ **Resuelto en la historia 03b (2026-12-15):** el parámetro ahora se llama `limite`, es un entero de 1 a 100 (por defecto 50) y lo valida `ListarAuditoriaDto`; un valor fuera de rango o que no es un entero responde 400, y `?limit=` también responde 400.
4. 🟠 **Carrera al borrar un bloque horario.** `BloquesHorariosService.remove` (líneas 107–121) revisa si hay reserva y después borra, sin transacción ni bloqueo. Si un paciente reserva el bloque entre los dos pasos, `repo.remove` choca con la clave foránea y responde 500 en vez de 409. Arreglo propuesto: hacer la revisión y el borrado dentro de `dataSource.transaction` con `pessimistic_write` sobre el bloque, como `reservas.service`. Toca la lógica de bloqueo, así que exige un test que lo cubra primero.
5. ✅ ~~🟡 **CORS responde 500 a orígenes no permitidos.** En `configurar-app.ts` (línea 49) el callback recibe `new Error(...)`, y Nest lo convierte en 500 con traza en el log. Arreglo propuesto: `callback(null, false)` (y un log si hace falta), para que la respuesta salga sin cabeceras CORS.~~ **Resuelto en la historia 03c (2026-12-16):** el callback responde `callback(null, false)` y deja un aviso en el log con el `Logger` de Nest (contexto `'CORS'`); la respuesta sale sin cabeceras CORS y no es 500. Lo cubre `test/cors-sin-500.e2e-spec.ts`.

**Detalles menores**

1. 🟢 **`@UseGuards` redundantes nuevos.** La rama añade `@UseGuards(JwtGuard, RolesGuard)` en `centros-medicos.controller.ts`, `pacientes.controller.ts` (a nivel de clase) y `bloques-horarios.controller.ts`, aunque los guards ya son globales. Cada petición los ejecuta dos veces. En rutas nuevas basta con `@Roles(...)` y `@ApiBearerAuth()`; los existentes entran en la limpieza pendiente.
2. 🟢 **`eslint-disable` innecesario.** En `reservas.controller.ts` (línea 20), el `eslint-disable-next-line @typescript-eslint/no-unused-vars` sobre la importación de `PaginacionDto` sobra porque `listar` la usa. Si deja de usarse, el lint no lo avisaría. Arreglo propuesto: quitar el comentario.
3. 🟢 **Host y puerto de la base fijos en el e2e.** `test/e2e-env.ts` sobrescribe `DB_HOST`/`DB_PORT`/`DB_USER` sin forma de cambiarlos; solo `E2E_DB_ROOT_PASS` se puede ajustar. El e2e solo corre contra el MySQL de docker-compose (`localhost:3307`), lo que impediría usarlo en un CI con MySQL como servicio. Arreglo propuesto: aceptar `E2E_DB_HOST`/`E2E_DB_PORT` manteniendo `DB_NAME` fijo en `medialert_test`.

Hallazgo durante la historia 02d (2026-12-12, rama `fix/demo-segura`). Ya existía antes de la 02d:

1. 🟢 **Error de ESLint en `jwt.guard.ts`.** En la línea 33, `const req = ctx.switchToHttp().getRequest();` da `@typescript-eslint/no-unsafe-assignment`, porque `getRequest()` sin tipo devuelve `any`. El `eslint-disable` del inicio del archivo solo cubre `no-unsafe-member-access`. Arreglo propuesto: tipar la petición (`getRequest<{ headers: Record<string, string | undefined>; usuario?: JwtUsuario }>()`). Es un refactor aparte, protegido por los e2e de la 02.

Hallazgos del code review tras la 02d (2026-12-15, rama `fix/demo-segura`). Ninguno lo introdujo la rama; los demás hallazgos de esa revisión ya estaban anotados arriba (`ParseIntPipe` en centros médicos, `limit` de auditoría y `@UseGuards` redundantes).

**Problemas previos**

1. ✅ ~~🟡 **`sub` del token poco estricto.** `JwtGuard` (`jwt.guard.ts`, líneas 62–71) acepta cualquier `sub` que se convierta en un número finito. Un token bien firmado con `sub: ""` queda como usuario 0, y también pasan los negativos y valores como `"0x1"`. La 02d lo dejó fuera de alcance a propósito. Arreglo propuesto: exigir un entero positivo (`Number.isInteger(id) && id > 0`), en una historia pequeña con su propio e2e.~~ **Resuelto en la historia 03d (2026-12-17):** `JwtGuard` solo acepta un entero positivo, como número o como texto de solo dígitos; todo lo demás responde 401. Lo cubre `test/tokens-sub-invalido.e2e-spec.ts`.
2. ✅ ~~🟡 **`GET /bloques-horarios` sin límites.** La ruta es pública y `bloques-horarios.controller.ts` (líneas 62–68) convierte `pagina` y `limite` con `Number()` sin tope ni validación. Con `?limite=1000000` cualquiera se lleva la tabla entera, y con `?limite=abc` llega `NaN` a `take`. Arreglo propuesto: un DTO de query con `@IsInt`, `@Min` y `@Max`, como `PaginacionDto`.~~ **Resuelto en la historia 03b (2026-12-15):** la ruta usa `ListarBloquesDto`; `pagina` desde 1 y `limite` de 1 a 100 (por defecto 1 y 10), y los valores que no son enteros responden 400. Lo cubre `test/listados-con-limite.e2e-spec.ts`.

**Detalles menores**

1. 🟢 **S3 encendido en el e2e.** `test/e2e-env.ts` (líneas 30–34) define todas las variables `AWS_*` apuntando a LocalStack, así que `S3Service` arranca encendido. Un e2e futuro contra `/s3/*` intentaría conectarse a `localhost:4566` y fallaría si LocalStack no está corriendo, en vez de recibir el 503 documentado. Arreglo propuesto: dejar vacías las variables `AWS_*` en el e2e para que S3 quede apagado.
2. 🟢 **El chequeo `_test` no revisa la base que usa la app.** `test/global-setup-e2e.ts` (línea 13) valida la constante `BASE_DATOS_TEST`, no `process.env.DB_NAME`. Hoy son iguales, pero si alguien cambia `e2e-env.ts` para que `DB_NAME` venga del entorno, el setup recrearía `medialert_test` mientras la app escribe en otra base. Arreglo propuesto: comprobar también que `process.env.DB_NAME === BASE_DATOS_TEST`.

Candidatos a historia del code review de la historia 03 (2026-12-18, rama `fix/demo-segura`). Los tres quedaron fuera del alcance de la 03b y la 03c a propósito:

1. 🟡 **Responder 403 a orígenes no permitidos.** Desde la 03c, `configurar-app.ts` responde `callback(null, false)`: la petición de un origen no permitido llega al controlador y solo sale sin `Access-Control-Allow-Origin`. Una petición simple desde otro sitio (un formulario a una ruta pública como `POST /autenticacion/registrar`) ejecuta la acción, aunque el navegador oculte la respuesta. Riesgo bajo, porque el token va en `Authorization` y no en cookies. Arreglo propuesto: un middleware que revise `Origin` y responda 403 antes de llegar al controlador.
2. 🟡 **Validar el formato de `desde` y `hasta` en `GET /bloques-horarios`.** `ListarBloquesDto` (`listar-bloques.dto.ts`, línea 29) solo usa `@IsString()`. Con `?desde=abc` MySQL compara la fecha con un texto y responde 200 con una lista vacía o incorrecta, en vez de 400. Arreglo propuesto: `@IsDateString()` en los dos campos, con su test.
3. 🟢 **Limitar los avisos de CORS en el log.** `configurar-app.ts` (línea 52) escribe un aviso por cada origen rechazado, con el `Origin` que manda el cliente. Un script puede llenar el log de Render con miles de avisos y esconder los eventos reales. Arreglo propuesto: limitar o muestrear el aviso (por ejemplo, uno por origen cada cierto tiempo), o bajarlo a nivel `debug`.

Pendientes anotados durante la historia 04a (2026-12-19, rama `fix/demo-segura`):

1. ✅ ~~🟡 **Falta un e2e de `POST /seed/bootstrap`.** La ruta es pública y se usa para el primer seed en producción (base vacía en TiDB). Hoy solo la protege, de forma indirecta, que llama al mismo `SeedService.ejecutarSeedBase()` que `/seed/base`, que sí cubre `test/seed-usuarios-demo.e2e-spec.ts`. Arreglo propuesto: un e2e con dos casos: con `SEED_BOOTSTRAP_ENABLED` distinto de `true` responde 403, y con `true` responde 201 y crea los usuarios según las contraseñas configuradas.~~ **Resuelto en la historia 05c (2026-12-23):** `test/seed-bootstrap.e2e-spec.ts` cubre `true` (201; `admin@` y `recepcion@` entran con las contraseñas configuradas) y `TRUE` (403, no crea `admin@`). El caso sin la variable ya lo cubría `test/rutas-protegidas-por-defecto.e2e-spec.ts`.
2. 🟡 **`JwtGuard` acepta tokens de usuarios que no existen.** El guard solo revisa la firma, `sub` y `rol` del token; no busca al usuario en la base. Un token bien firmado con `{ sub: 999, rol: 'ADMIN' }` pasa aunque no haya usuario 999, y un usuario borrado o con `activo: false` sigue entrando hasta que su token vence (`JWT_EXPIRA`). El riesgo depende de que `JWT_SECRETO` no se filtre. Arreglo propuesto: buscar al usuario por `sub` y rechazar con 401 si no existe, está inactivo o su rol ya no coincide, en una historia con su propio e2e. Ojo: varios e2e firman tokens de usuarios inventados y habría que revisarlos antes.

Pendientes anotados durante la historia 04c (2026-12-19, rama `fix/demo-segura`). Ya existían antes:

1. 🟡 **Salas de telemedicina con nombre predecible y sin marcar como privadas.** Los proveedores de video arman el nombre con `medialert-telemedicina-` más el id del bloque, y `daily-video.provider.ts` crea la sala en Daily sin pedir que sea privada. Con `TELEMEDICINA_VIDEO_PROVIDER=daily`, alguien podría adivinar el link de la consulta de otro paciente. Con `mock` (el valor por defecto) no hay riesgo. Arreglo propuesto: nombre de sala aleatorio (por ejemplo, con `randomUUID`) y sala privada en Daily con un token de acceso por participante, en una historia con su propio test.
2. 🟢 **El paciente puede dejar su reserva de telemedicina sin sala.** `CrearReservaTelemedicinaDto` acepta `generarSalaAutomaticamente`. Si el paciente envía `false` en `POST /telemedicina/reservar`, la reserva se crea con `linkTelemedicina` vacío y la cita queda sin link. No permite poner un link falso, y el frontend siempre envía `true`, así que solo pasa llamando a la API directamente. Arreglo propuesto: quitar el campo del DTO del paciente (y del frontend, que hoy lo envía) y que el sistema decida siempre si crea la sala, en una historia con su propio test.

Pendientes anotados durante la historia 04d (2026-12-21, rama `fix/demo-segura`):

1. 🟢 **`src/.env.example` sigue desactualizado.** No tiene `TRUST_PROXY_SALTOS`, las variables `SEED_*_CONTRASENA`, las de AWS ni `SWAGGER_ENABLED`. Quien lo copie arma un `.env` incompleto. Ya figura en la limpieza (§6, mejora 9). Arreglo propuesto: borrarlo y dejar solo el `.env.example` de la raíz.
2. 🟡 **Verificación manual en producción sin Swagger.** TESTING.md usa Swagger en casi todos los pasos y en Render está apagado. Para la historia 05: encenderlo un rato con `SWAGGER_ENABLED=true` y apagarlo al terminar, o usar la UI o curl.

Pendientes anotados durante la historia 04f (2026-12-22, rama `fix/demo-segura`):

1. 🟢 **`GET /agenda` acepta `medicoId` negativo o `0`.** `ParseIntPipe` acepta cualquier entero, así que `medicoId=-1` o `0` responde 200 con la agenda vacía (no hay médico con ese id). No rompe nada ni filtra datos. Arreglo propuesto, si se quiere un 400: un pipe o DTO de query con `@IsInt() @Min(1)`, en una historia con su test.

Hallazgos del code review de la historia 04 (2026-12-22, rama `fix/demo-segura`, rango `c81be87..HEAD`). El 1 (aviso si falta `TRUST_PROXY_SALTOS` en Render) y el 8 (trim de la contraseña del seed) pasan a las historias 04g y 04h, ✅ resueltas el 2026-12-22: la app avisa al arrancar en Render sin `TRUST_PROXY_SALTOS` (`test/trust-proxy-aviso-render.e2e-spec.ts`), y el seed sigue recortando la contraseña del personal pero lo avisa en `avisos` (`test/seed-contrasena-recortada.e2e-spec.ts`); el 2, el 4, el 7 y el 10 ya estaban decididos o anotados. Quedan pendientes:

1. 🟢 **El límite de login cuenta por IP, también los intentos correctos.** Decisión de la 04b, válida para la demo. Varias personas detrás de una misma IP pública (la recepción de una clínica, un NAT de empresa, el CGNAT de un operador móvil) comparten los 5 intentos por minuto. Arreglo propuesto si hay uso real: contar por IP más correo, o solo los intentos fallidos (`getTracker`/`skipIf` del `ThrottlerGuard`), en una historia con su test.
2. 🟡 **Sala de video huérfana si la reserva de telemedicina falla.** `telemedicina.service.ts` (`reservar`, línea 66) crea la sala con el proveedor de video antes de la transacción de la reserva. Si la reserva falla (bloque ya reservado, otra modalidad, usuario sin paciente), la sala queda creada. Con `mock` no cuesta nada; con Daily deja salas sueltas. Arreglo propuesto: crear la sala después de reservar y guardar el link, o borrarla si la reserva falla, en la misma historia que las salas predecibles (pendientes de la 04c, punto 1). Ojo: toca el flujo de reservas, así que el bloqueo pesimista necesita un test antes.
3. 🟢 **`GET /agenda` no valida `fecha`.** Con `fecha=abc`, `new Date('abcT00:00:00')` da una fecha inválida que llega a la consulta. El review supone que responde 500; no está comprobado y puede que responda 200 con la agenda vacía. Arreglo propuesto: `@IsDateString()` en un DTO de query, junto con `desde`/`hasta` de bloques horarios (candidatos de la 03, punto 2).
4. 🟢 **El seed no avisa si el personal ya existía con otra contraseña.** En una base sembrada antes de la 04a, `admin@` y `recepcion@` siguen con `123456` y el seed responde sin avisos, porque solo crea lo que falta (decisión de la 04a; TiDB parte vacía). Solo afecta a bases locales viejas. Arreglo propuesto: un aviso cuando el usuario ya existe y la contraseña configurada no coincide con su hash. **Relacionado (anotado el 2026-12-22, tras la 04h):** el aviso de espacios recortados ("Se recortaron espacios… entra con la contraseña sin esos espacios") aparece aunque `admin@` o `recepcion@` ya existan. En ese caso el seed no crea ni cambia el usuario, así que el texto puede ser falso: se sigue entrando con la contraseña antigua. Se resuelven juntos más adelante: el seed debería distinguir "creado" de "ya existía" en sus avisos.

Pendientes anotados en la historia 05 (2026-12-23, rama `fix/demo-segura`):

1. 🟡 **Los 20 specs unitarios generados por `nest g` siguen fallando.** `npm test` da hoy 20 suites que fallan y 4 que pasan (18 tests fallidos de 32). Pasan `app.controller.spec`, `usuarios.controller.spec`, `aws/s3.service.spec` y `opciones-base-datos.spec` (05a). Los que fallan son los "should be defined" sin mocks de §4, así que `npm test` nunca sale en verde y un fallo nuevo se esconde entre ellos. Arreglo propuesto: borrarlos o arreglarlos (agregar los mocks), en una historia aparte. Es el punto 1 de "Qué falta" en §4.

Pendientes anotados durante la historia 07d (2026-12-31, rama `chore/mysql-clave-publica`):

1. 🟢 **El mensaje de `test/global-setup-e2e.ts` despista cuando falla la autenticación.** Ante cualquier error de conexión pregunta "¿Está corriendo "docker compose up -d"?", aunque MySQL esté arriba y el problema sea el login (contraseña de root equivocada o, como en la 07d, la clave pública no permitida). La causa real sí aparece, pero al final, en "Detalle". Arreglo propuesto: hacer esa pregunta solo si nadie responde en el puerto (`ECONNREFUSED`) y, en los demás casos, mostrar primero la causa.
2. 🟡 **Con SSL, el backend no comprueba que el certificado sea del servidor de la base (historia 07e, pendiente).** Ya existía desde la 05a; lo encontró el code review de la 07d. `src/opciones-base-datos.ts` pide `rejectUnauthorized: true`, que exige un certificado de una autoridad confiable, pero mysql2 solo compara el nombre del servidor con `verifyIdentity: true`. Quien pueda interceptar la conexión entre Render y TiDB podría presentar un certificado válido de otro dominio y obtener la contraseña de la base. Arreglo propuesto: agregar `verifyIdentity: true` a las opciones de `ssl`, con su test unitario primero. Antes de unir, probar la conexión a TiDB con esa opción: los e2e no usan TLS y, si el nombre no calza, producción no conecta.

Mejoras de cadena de suministro (2026-12-31, rama `chore/bloquear-scarf`):

1. ✅ **Script de telemetría de `@scarf/scarf` bloqueado.** Llega por `@nestjs/swagger` (`swagger-ui-dist`) y, al instalar, corría un script que envía estadísticas a `scarf.sh`. En local se ejecutó; en CI y Render, que instalan igual, no se comprobó. No aporta nada a la app. Se bloqueó con `npm install-scripts deny @scarf/scarf`, que agrega `allowScripts` a `package.json`. Comprobado con un `npm ci` limpio: el script no corre y Swagger funciona igual.
2. 🟢 **Los demás scripts de instalación siguen sin revisar.** npm 11 solo avisa y los ejecuta igual. Hoy son `bcrypt` (producción; trae binarios compilados) y `@parcel/watcher` (desarrollo, por Jest) en el backend, y `fsevents` (desarrollo, solo Mac) en el frontend. Arreglo propuesto: aprobar los necesarios y activar `strict-allow-scripts`, para que un script nuevo de una dependencia detenga la instalación en vez de correr con un aviso.
