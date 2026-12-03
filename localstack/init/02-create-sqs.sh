#!/bin/sh
set -eu

QUEUE_NAME="medialert-archivos-queue"
AWS_REGION="${AWS_DEFAULT_REGION:-us-east-1}"

log() {
  echo "[localstack-init] $1"
}

if command -v awslocal >/dev/null 2>&1; then
  AWS_CMD="awslocal"
else
  log "awslocal no está disponible dentro del contenedor"
  exit 1
fi

log "Inicializando cola SQS demo en región ${AWS_REGION}"

if ${AWS_CMD} sqs get-queue-url --queue-name "${QUEUE_NAME}" >/dev/null 2>&1; then
  log "La cola ${QUEUE_NAME} ya existe. No se crea nuevamente."
else
  log "Creando cola ${QUEUE_NAME}"
  ${AWS_CMD} sqs create-queue \
    --queue-name "${QUEUE_NAME}" \
    --region "${AWS_REGION}"
  log "Cola ${QUEUE_NAME} creada correctamente"
fi

log "Colas disponibles actualmente:"
${AWS_CMD} sqs list-queues
