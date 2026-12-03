#!/bin/sh
set -eu

TABLE_NAME="medialert-auditoria"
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

log "Inicializando tabla DynamoDB demo en región ${AWS_REGION}"

if ${AWS_CMD} dynamodb describe-table --table-name "${TABLE_NAME}" >/dev/null 2>&1; then
  log "La tabla ${TABLE_NAME} ya existe. No se crea nuevamente."
else
  log "Creando tabla ${TABLE_NAME}"
  ${AWS_CMD} dynamodb create-table \
    --table-name "${TABLE_NAME}" \
    --attribute-definitions \
      AttributeName=archivoId,AttributeType=S \
      AttributeName=timestamp,AttributeType=S \
    --key-schema \
      AttributeName=archivoId,KeyType=HASH \
      AttributeName=timestamp,KeyType=RANGE \
    --billing-mode PAY_PER_REQUEST \
    --region "${AWS_REGION}" >/dev/null
  log "Tabla ${TABLE_NAME} creada correctamente"
fi

log "Tablas disponibles actualmente:"
${AWS_CMD} dynamodb list-tables --query 'TableNames'
