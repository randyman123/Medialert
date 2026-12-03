#!/bin/sh
set -eu

API_NAME="medialert-api"
STAGE_NAME="prod"
FUNCTION_NAME="consultar-auditoria-clinica"
LAMBDA_ARN="arn:aws:lambda:us-east-1:000000000000:function:${FUNCTION_NAME}"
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

log "Inicializando API Gateway en región ${AWS_REGION}"

API_ID=$(${AWS_CMD} apigateway get-rest-apis \
  --query "items[?name=='${API_NAME}'].id | [0]" --output text)

if [ "${API_ID}" != "None" ] && [ -n "${API_ID}" ]; then
  log "El REST API ${API_NAME} ya existe (${API_ID}). No se crea nuevamente."
else
  log "Creando REST API ${API_NAME}"
  API_ID=$(${AWS_CMD} apigateway create-rest-api --name "${API_NAME}" --query 'id' --output text)
  log "REST API ${API_NAME} creado (${API_ID})"
fi

ROOT_ID=$(${AWS_CMD} apigateway get-resources \
  --rest-api-id "${API_ID}" --query "items[?path=='/'].id | [0]" --output text)

AUDITORIA_ID=$(${AWS_CMD} apigateway get-resources \
  --rest-api-id "${API_ID}" --query "items[?path=='/auditoria'].id | [0]" --output text)

if [ "${AUDITORIA_ID}" = "None" ] || [ -z "${AUDITORIA_ID}" ]; then
  log "Creando recurso /auditoria"
  AUDITORIA_ID=$(${AWS_CMD} apigateway create-resource \
    --rest-api-id "${API_ID}" --parent-id "${ROOT_ID}" \
    --path-part "auditoria" --query 'id' --output text)
else
  log "Recurso /auditoria ya existe (${AUDITORIA_ID})"
fi

ARCHIVO_ID_RESOURCE=$(${AWS_CMD} apigateway get-resources \
  --rest-api-id "${API_ID}" --query "items[?path=='/auditoria/{archivoId}'].id | [0]" --output text)

if [ "${ARCHIVO_ID_RESOURCE}" = "None" ] || [ -z "${ARCHIVO_ID_RESOURCE}" ]; then
  log "Creando recurso /auditoria/{archivoId}"
  ARCHIVO_ID_RESOURCE=$(${AWS_CMD} apigateway create-resource \
    --rest-api-id "${API_ID}" --parent-id "${AUDITORIA_ID}" \
    --path-part "{archivoId}" --query 'id' --output text)
else
  log "Recurso /auditoria/{archivoId} ya existe (${ARCHIVO_ID_RESOURCE})"
fi

log "Configurando metodo GET + integracion proxy hacia ${FUNCTION_NAME}"
${AWS_CMD} apigateway put-method \
  --rest-api-id "${API_ID}" --resource-id "${ARCHIVO_ID_RESOURCE}" \
  --http-method GET --authorization-type NONE >/dev/null

${AWS_CMD} apigateway put-integration \
  --rest-api-id "${API_ID}" --resource-id "${ARCHIVO_ID_RESOURCE}" \
  --http-method GET --type AWS_PROXY --integration-http-method POST \
  --uri "arn:aws:apigateway:${AWS_REGION}:lambda:path/2015-03-31/functions/${LAMBDA_ARN}/invocations" >/dev/null

log "Publicando deployment en el stage ${STAGE_NAME}"
${AWS_CMD} apigateway create-deployment \
  --rest-api-id "${API_ID}" --stage-name "${STAGE_NAME}" >/dev/null

log "API Gateway listo."
log "API_ID: ${API_ID}"
log "URL: http://localhost:4566/restapis/${API_ID}/${STAGE_NAME}/_user_request_/auditoria/{archivoId}"
