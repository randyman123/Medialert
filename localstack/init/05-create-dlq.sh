#!/bin/sh
set -eu

QUEUE_NAME="medialert-archivos-queue"
DLQ_NAME="medialert-archivos-dlq"
MAX_RECEIVE_COUNT=3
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

log "Inicializando DLQ en región ${AWS_REGION}"

if ${AWS_CMD} sqs get-queue-url --queue-name "${DLQ_NAME}" >/dev/null 2>&1; then
  log "La cola ${DLQ_NAME} ya existe. No se crea nuevamente."
else
  log "Creando cola ${DLQ_NAME}"
  ${AWS_CMD} sqs create-queue \
    --queue-name "${DLQ_NAME}" \
    --region "${AWS_REGION}"
  log "Cola ${DLQ_NAME} creada correctamente"
fi

DLQ_URL=$(${AWS_CMD} sqs get-queue-url --queue-name "${DLQ_NAME}" --query 'QueueUrl' --output text)
DLQ_ARN=$(${AWS_CMD} sqs get-queue-attributes \
  --queue-url "${DLQ_URL}" --attribute-names QueueArn \
  --query 'Attributes.QueueArn' --output text)

log "DLQ ARN: ${DLQ_ARN}"

QUEUE_URL=$(${AWS_CMD} sqs get-queue-url --queue-name "${QUEUE_NAME}" --query 'QueueUrl' --output text)

log "Configurando redrive policy en ${QUEUE_NAME} (maxReceiveCount=${MAX_RECEIVE_COUNT})"
REDRIVE_POLICY=$(node -e "console.log(JSON.stringify(JSON.stringify({deadLetterTargetArn: '${DLQ_ARN}', maxReceiveCount: '${MAX_RECEIVE_COUNT}'})))")

${AWS_CMD} sqs set-queue-attributes \
  --queue-url "${QUEUE_URL}" \
  --attributes "{\"RedrivePolicy\": ${REDRIVE_POLICY}}"

log "Redrive policy aplicada. Atributos actuales de ${QUEUE_NAME}:"
${AWS_CMD} sqs get-queue-attributes \
  --queue-url "${QUEUE_URL}" \
  --attribute-names RedrivePolicy
