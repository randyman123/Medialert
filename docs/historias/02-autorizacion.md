# 02 · Autorización

> Estado: división aceptada (orden 02a → 02b → 02c). **02a terminada** (aprobada 2026-12-10, terminada 2026-12-11); 02b y 02c pendientes de refinar.
> Decisiones: "personal autorizado" = ADMIN y RECEPCION (sin MEDICO); el paciente recibe 403 también en su propia ficha por ahora; 02a se prueba con un e2e y tokens firmados con el secreto de test.
> Contexto: `docs/auditoria.md`, §2 Autorización (hallazgos críticos y altos) y mejora 1 (§6).

## División propuesta

La historia original ("solo el personal autorizado accede a datos de pacientes y modifica centros médicos y la agenda") necesita más de 3 criterios, así que se divide en tres:

- **02a · Datos de pacientes protegidos.** Como clínica, quiero que solo el personal autorizado vea los datos de los pacientes y el listado de todas las reservas, para proteger su información.
- **02b · Catálogo y agenda protegidos.** Como clínica, quiero que solo el personal autorizado pueda crear, modificar o borrar centros médicos y borrar bloques de la agenda, para que nadie borre datos de la demo.
- **02c · Rutas protegidas por defecto.** Como dueño de la demo, quiero que cualquier ruta nueva exija sesión salvo que se marque como pública, para no volver a dejar huecos por olvido.
  - Hallazgo (2026-12-11, durante la 02a): `RolesGuard` deja pasar a todos cuando `@Roles` está vacío o no existe (fail-open). La 02c debería negar por defecto.
  - Hallazgo (2026-12-11, code review de la 02a): la rama agrega `AppController` a `AppModule`, así que producción expone `GET /` ("Hello World!") sin guard ni `@Public()`. Al activar los guards globales, decidir si queda como health check marcado `@Public()` o se quita (el e2e `app.e2e-spec.ts` lo usa).
  - Hallazgo (2026-12-11, code review de la 02a): `JwtGuard` confía en el `rol` y el `sub` del token sin comprobarlos (ni contra `RolUsuario` ni contra la base de datos). Si a un ADMIN se le baja el rol o se borra su cuenta, su token sigue pasando `@Roles` hasta que vence. Mínimo: validar que `rol` sea un valor de `RolUsuario`.

Seguimos con **02b**.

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
