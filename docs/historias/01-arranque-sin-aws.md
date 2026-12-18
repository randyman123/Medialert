# 01 · Arranque sin AWS

> Estado: **terminada** (aprobada 2026-12-07, terminada 2026-12-08).
> Decisiones: `/s3/*` responde 503 si S3 está desactivado; una configuración a medias cuenta como "sin variables".
> Contexto: `docs/auditoria.md`, mejora 8 (§6) y riesgo de despliegue 1 (§5).

## Historia
Como dueño de la demo, quiero que el backend arranque aunque no estén configuradas las variables AWS, para poder desplegarlo gratis sin S3.

## Criterios de aceptación
- [x] Dado que no están configuradas las variables AWS, cuando arranco el backend, entonces arranca y el resto de la API (login, reservas, etc.) responde con normalidad.
- [x] Dado que no están configuradas las variables AWS, cuando arranco el backend, entonces el log muestra un aviso claro de que S3 está desactivado y qué variables faltan.
- [x] Dado que S3 está desactivado, cuando un usuario ADMIN o RECEPCION llama a cualquier endpoint de archivos S3, entonces recibe un error claro de "servicio no disponible" (503), no un 500 genérico.

## Plan
- El servicio de S3 deja de lanzar un error al construirse: si falta alguna variable, queda "desactivado" y registra un aviso con las variables que faltan.
- Si todas las variables están presentes, el comportamiento es igual que hoy (mismo cliente, mismos endpoints).
- Cada operación de S3 comprueba primero si el servicio está activo; si no, responde 503 con un mensaje claro.
- Tests unitarios del servicio con una configuración falsa (sin variables / con variables), sin tocar LocalStack.

## Fuera de alcance
- Mover `mis-archivos` a S3 (Fase 4 de la auditoría, rama `wip/mis-archivos-s3`).
- Añadir un flag tipo `AWS_ENABLED` para activar/desactivar el módulo.
- Cambios en el frontend.
- Revisar o cambiar las variables en el panel de Render.
- Arreglar los demás `*.spec.ts` rotos.

## Sugerencias (tú decides)
- Empezar el ciclo TDD por el primer criterio con un test unitario de `S3Service` (no existe spec hoy), en vez de un e2e: `test/e2e-env.ts` fuerza variables `AWS_*` falsas, así que el e2e no puede probar el caso "sin AWS" sin cambiar esa preparación.
