# MediAlert Local Testing Guide

Guia de pruebas locales para validar el proyecto completo antes de deploy.

Alcance:
- backend NestJS + TypeORM + MySQL
- frontend React + Vite
- entorno local/demo

## 1. Preparacion

### Backend

Directorio:

```bash
/Users/randyvilchesmella/desa/medialert-backend
```

Instalacion y arranque:

```bash
npm install
docker compose up -d
npm run start:dev
```

Swagger (requiere `SWAGGER_ENABLED=true` en tu `.env` local; sin esa variable `/api` responde 404):

```text
http://localhost:3000/api
```

Todos los pasos de este checklist que usan el canal "Swagger" necesitan `SWAGGER_ENABLED=true`. En producción (Render) Swagger está apagado: para probar ahí, enciéndelo un rato y apágalo al terminar, o usa la UI o curl.

### Frontend

Directorio:

```bash
/Users/randyvilchesmella/desa/medialert/frontend
```

Instalacion y arranque:

```bash
npm install
npm run dev
```

App:

```text
http://localhost:5173
```

### Variables minimas recomendadas

Backend `.env`:

```env
APP_PORT=3000
DB_HOST=localhost
DB_PORT=3307
DB_USER=medialert_user
DB_PASS=medialert_pass
DB_NAME=medialert
# Solo para el MySQL de Docker (sin SSL); nunca en Render
DB_PERMITIR_CLAVE_PUBLICA=true
JWT_SECRETO=super-secret-dev
JWT_EXPIRA=8h
SEED_BOOTSTRAP_ENABLED=true
SEED_ADMIN_CONTRASENA=<elige una contraseña>
SEED_RECEPCION_CONTRASENA=<elige una contraseña>
```

Notas:
- Configura `SEED_ADMIN_CONTRASENA` y `SEED_RECEPCION_CONTRASENA` ANTES de llamar a `POST /seed/bootstrap`. Si falta alguna, el seed no crea ese usuario (lo avisa en `avisos` de la respuesta) y te puedes quedar sin admin.
- `SEED_BOOTSTRAP_ENABLED=true` se usa solo para inicializar una base vacia.
- Despues del bootstrap, vuelve a `false`.

## 2. Credenciales Demo Esperadas

Generadas tanto por `POST /seed/bootstrap` como por `POST /seed/base`:

- `paciente@medialert.cl / demo-medialert` (publica a proposito, la muestra la pantalla de login)
- `admin@medialert.cl` / valor de `SEED_ADMIN_CONTRASENA`
- `recepcion@medialert.cl` / valor de `SEED_RECEPCION_CONTRASENA`

Credencial principal para preparar y validar el entorno:

- `admin@medialert.cl` / valor de `SEED_ADMIN_CONTRASENA`

## 3. Orden Recomendado De Prueba

1. Bootstrap del seed
2. Login admin
3. Login paciente
4. Especialidades
5. Medicos
6. Disponibilidad presencial
7. Reserva presencial
8. Mis reservas
9. Cancelacion
10. Telemedicina
11. Mis archivos
12. Pastillero

## 4. Checklist De Pruebas

### A. Bootstrap inicial del seed

Canal:
- Swagger

Rol:
- sin token, solo si `SEED_BOOTSTRAP_ENABLED=true`

Endpoint:
- `POST /seed/bootstrap`

Resultado esperado:
- respuesta `201`
- crea admin y recepcion (si sus variables `SEED_*` estan configuradas) y el paciente demo
- `avisos` vacio; si falta una contraseña, `avisos` dice cual
- crea especialidad demo
- crea medico demo
- crea bloques futuros presenciales y de telemedicina

Paso de cierre:
- cambiar `SEED_BOOTSTRAP_ENABLED=false` en `.env`

### B. Login admin

Canal:
- Swagger

Rol:
- admin

Endpoint:
- `POST /autenticacion/login`

Body:

```json
{
  "correo": "admin@medialert.cl",
  "contrasena": "<valor de SEED_ADMIN_CONTRASENA>"
}
```

Resultado esperado:
- devuelve `accessToken`

### C. Login paciente

Canal:
- Swagger y UI

Rol:
- paciente

Endpoint:
- `POST /autenticacion/login`

Body:

```json
{
  "correo": "paciente@medialert.cl",
  "contrasena": "demo-medialert"
}
```

Resultado esperado:
- devuelve `accessToken`
- el token permite usar reservas, archivos y pastillero

### D. Especialidades

Canal:
- Swagger y UI

Rol:
- publico o usuario autenticado

Endpoint:
- `GET /especialidades`

Pantalla:
- `/especialidades`

Resultado esperado:
- aparece al menos `Medicina General`

### E. Medicos por especialidad

Canal:
- Swagger y UI

Rol:
- publico o usuario autenticado

Endpoint:
- `GET /medicos?especialidadId=<id>`

Pantalla:
- `/medicos?especialidadId=<id>&especialidadNombre=Medicina%20General`

Resultado esperado:
- aparece al menos un medico demo
- desde UI se puede navegar a agenda presencial

### F. Disponibilidad presencial

Canal:
- Swagger y UI

Rol:
- paciente

Endpoint:
- `GET /medicos/{medicoId}/disponibilidad?fecha=2026-04-13`

Pantalla:
- `/agenda?medicoId=<id>&medicoNombre=<nombre>&especialidadId=<id>&especialidadNombre=<nombre>`

Datos de prueba:
- usa el `medicoId` que devuelva bloques reales
- fecha sugerida: la primera futura con bloques del seed

Resultado esperado:
- respuesta con `bloques` no vacios
- en UI aparecen dias disponibles y horarios

### G. Reserva presencial

Canal:
- Swagger y UI

Rol:
- paciente

Endpoint:
- `POST /reservas`

Body:

```json
{
  "bloqueHorarioId": 1,
  "motivo": "Control general"
}
```

Pantalla:
- `/agenda`

Resultado esperado:
- se crea una reserva
- el bloque usado pasa a `RESERVADO`
- la agenda ya no debe ofrecer ese bloque como disponible

### H. Mis reservas

Canal:
- Swagger y UI

Rol:
- paciente

Endpoint:
- `GET /reservas/mis`

Pantalla:
- `/mis-reservas`

Resultado esperado:
- aparece la reserva activa del paciente autenticado
- no deben listarse reservas canceladas

### I. Cancelacion de reserva

Canal:
- Swagger y UI

Rol:
- paciente dueño de la reserva

Endpoint:
- `PATCH /reservas/{id}/cancelar`

Pantalla:
- `/mis-reservas`

Resultado esperado:
- la reserva queda en estado `CANCELADA`
- el bloque asociado vuelve a `DISPONIBLE`
- `GET /reservas/mis` ya no debe mostrar esa reserva

Validacion posterior:
- repetir `GET /medicos/{medicoId}/disponibilidad?fecha=...`
- el bloque cancelado debe reaparecer

### J. Telemedicina

Canal:
- Swagger y UI

Rol:
- paciente

Endpoints:
- `GET /telemedicina/especialidades`
- `GET /telemedicina/medicos/{especialidadId}`
- `GET /telemedicina/horarios/{medicoId}?fecha=2026-04-13`
- `POST /telemedicina/reservar`

Pantallas:
- `/telemedicina`
- `/telemedicina/medicos/:especialidadId`
- `/telemedicina/agenda/:medicoId`

Body de reserva sugerido:

```json
{
  "bloqueHorarioId": 1,
  "motivo": "Consulta remota de seguimiento"
}
```

Resultado esperado:
- especialidades con disponibilidad remota visibles
- medicos con agenda remota visibles
- horarios remotos visibles
- reserva telemedica creada
- si el proveedor mock esta activo, se genera link demo

### K. Mis archivos

Canal:
- Swagger y UI

Rol:
- paciente

Endpoints:
- `POST /mis-archivos`
- `GET /mis-archivos/mis`
- `GET /mis-archivos/{id}`
- `GET /mis-archivos/{id}/descargar`
- `DELETE /mis-archivos/{id}`

Pantalla:
- `/mis-archivos`

Datos de prueba:
- categoria: `EXAMEN`
- archivo pequeno `.pdf`, `.jpg` o `.png`

Resultado esperado:
- el archivo se sube sin error
- aparece listado en "mis archivos"
- se puede ver detalle y descargar
- se puede eliminar siendo el paciente dueño

### L. Pastillero

Canal:
- Swagger y UI

Rol:
- paciente

Endpoints:
- `POST /pastillero`
- `GET /pastillero/mis`
- `GET /pastillero/{id}`
- `PATCH /pastillero/{id}`
- `DELETE /pastillero/{id}`

Pantalla:
- `/pastillero`

Body sugerido:

```json
{
  "nombreMedicamento": "Paracetamol",
  "dosis": "500 mg",
  "horaInicio": "08:00",
  "fechaInicio": "2026-04-13",
  "frecuenciaHoras": 8,
  "duracionDias": 5,
  "alarmaActiva": true,
  "recordarMinutosAntes": 15,
  "whatsappRecordatorioActivo": false,
  "observaciones": "Despues de comidas"
}
```

Resultado esperado:
- el medicamento se crea
- aparece en la lista de activos
- detalle correcto
- actualizacion correcta
- eliminacion logica correcta

## 5. Prueba Rapida De Regresion

Si el tiempo es limitado, validar al menos:

1. `POST /seed/bootstrap`
2. `POST /autenticacion/login` como admin
3. `POST /autenticacion/login` como paciente
4. `GET /especialidades`
5. `GET /medicos?especialidadId=...`
6. `GET /medicos/{medicoId}/disponibilidad?fecha=...`
7. `POST /reservas`
8. `GET /reservas/mis`
9. `PATCH /reservas/{id}/cancelar`
10. `GET /telemedicina/especialidades`
11. `POST /mis-archivos`
12. `POST /pastillero`

## 6. Resultado Esperado Global Antes De Deploy

El proyecto queda listo para publicar si se cumple todo esto:

- bootstrap inicial ejecuta sin bloqueo circular
- admin y paciente pueden iniciar sesion
- el paciente ve especialidades y medicos
- la agenda presencial muestra bloques reales
- reservar cambia el bloque a `RESERVADO`
- cancelar devuelve el bloque a `DISPONIBLE`
- telemedicina lista y reserva correctamente
- mis archivos funciona con subida, listado y descarga
- pastillero funciona con CRUD basico del paciente

## 7. Tests Automatizados E2E

Los e2e arrancan la app completa (`AppModule`) contra el MySQL de docker-compose,
pero en una base separada: `medialert_test`. No tocan la base `medialert` ni AWS real.

Requisito: MySQL de docker-compose corriendo (LocalStack no hace falta).

```bash
docker compose up -d
npm run test:e2e
```

Que pasa al ejecutarlo:

1. `test/global-setup-e2e.ts` entra como root de MySQL, borra y recrea `medialert_test`
   y da permisos a `medialert_user`. Solo acepta nombres de base que terminen en `_test`.
2. `test/e2e-env.ts` fija las variables del test por encima del `.env`:
   base `medialert_test`, credenciales AWS falsas, WhatsApp y video en `mock`,
   seed desactivado y archivos en una carpeta temporal.
3. TypeORM (`synchronize: true`) crea las tablas en la base de test al arrancar.

Notas:

- Si cambiaste la contrasena de root de MySQL: `E2E_DB_ROOT_PASS=... npm run test:e2e`.
- Cada spec e2e debe cerrar la app con `afterAll(() => app.close())`; si no,
  Jest se queda colgado por la conexion a MySQL y el cron del pastillero.
- Error `No pude conectar a MySQL`: revisa que `docker compose up -d` este corriendo.
