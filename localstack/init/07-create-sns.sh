#!/bin/sh
set -eu

TOPIC_NAME="medialert-notificaciones"
TEST_EMAIL="notificaciones-demo@medialert.cl"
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

log "Inicializando topic SNS en región ${AWS_REGION}"

# sns create-topic es idempotente por naturaleza: mismo nombre siempre
# devuelve el mismo TopicArn, no crea un duplicado.
TOPIC_ARN=$(${AWS_CMD} sns create-topic --name "${TOPIC_NAME}" --query 'TopicArn' --output text)
log "Topic ${TOPIC_NAME}: ${TOPIC_ARN}"

YA_SUSCRITO=$(${AWS_CMD} sns list-subscriptions-by-topic \
  --topic-arn "${TOPIC_ARN}" \
  --query "length(Subscriptions[?Endpoint=='${TEST_EMAIL}'])")

if [ "${YA_SUSCRITO}" != "0" ]; then
  log "El email ${TEST_EMAIL} ya esta suscrito. No se suscribe nuevamente."
else
  log "Suscribiendo ${TEST_EMAIL} (email, vía SES capturado localmente - no se envía nada real)"
  ${AWS_CMD} sns subscribe \
    --topic-arn "${TOPIC_ARN}" \
    --protocol email \
    --notification-endpoint "${TEST_EMAIL}" >/dev/null
  log "Suscripcion creada"
fi

log "Suscripciones actuales del topic:"
${AWS_CMD} sns list-subscriptions-by-topic --topic-arn "${TOPIC_ARN}" --query 'Subscriptions[].{Protocolo:Protocol,Endpoint:Endpoint}'
