#!/bin/sh
set -eu

FUNCTION_NAME="procesar-archivo-clinico"
ROLE_NAME="medialert-lambda-procesar-archivo-role"
QUEUE_NAME="medialert-archivos-queue"
CONTAINER_NAME="medialert-localstack"
HANDLER="aws/lambda/procesar-archivo.handler"
RUNTIME="nodejs20.x"
BATCH_SIZE=5

PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BUILD_DIR="${PROJECT_ROOT}/build/lambda-procesar-archivo"
ZIP_FILE="${PROJECT_ROOT}/build/lambda-procesar-archivo.zip"
ZIP_FILE_NAME="$(basename "${ZIP_FILE}")"

log() {
  echo "[deploy-lambda] $1"
}

awslocal() {
  docker exec "${CONTAINER_NAME}" awslocal "$@"
}

log "1/6 Compilando proyecto (npm run build)"
(cd "${PROJECT_ROOT}" && npm run build >/dev/null)

log "2/6 Empaquetando handler + dependencias de produccion que usa"
DYNAMODB_VERSION=$(node -p "require('${PROJECT_ROOT}/package.json').dependencies['@aws-sdk/client-dynamodb']")
SNS_VERSION=$(node -p "require('${PROJECT_ROOT}/package.json').dependencies['@aws-sdk/client-sns']")

rm -rf "${BUILD_DIR}"
mkdir -p "${BUILD_DIR}/aws/lambda"
cp "${PROJECT_ROOT}/dist/aws/lambda/procesar-archivo.js" "${BUILD_DIR}/aws/lambda/"

cat > "${BUILD_DIR}/package.json" <<EOF
{
  "name": "lambda-procesar-archivo",
  "private": true,
  "dependencies": {
    "@aws-sdk/client-dynamodb": "${DYNAMODB_VERSION}",
    "@aws-sdk/client-sns": "${SNS_VERSION}"
  }
}
EOF

(cd "${BUILD_DIR}" && npm install --omit=dev --no-audit --no-fund --silent)

rm -f "${ZIP_FILE}"
(cd "${BUILD_DIR}" && zip -rq "${ZIP_FILE}" .)
log "Paquete generado: ${ZIP_FILE} ($(du -h "${ZIP_FILE}" | cut -f1))"

log "3/6 Resolviendo ARNs del role IAM y de la cola SQS"
ROLE_ARN=$(awslocal iam get-role \
  --role-name "${ROLE_NAME}" --query 'Role.Arn' --output text)

QUEUE_URL=$(awslocal sqs get-queue-url \
  --queue-name "${QUEUE_NAME}" --query 'QueueUrl' --output text)

QUEUE_ARN=$(awslocal sqs get-queue-attributes \
  --queue-url "${QUEUE_URL}" --attribute-names QueueArn \
  --query 'Attributes.QueueArn' --output text)

log "Role: ${ROLE_ARN}"
log "Cola: ${QUEUE_ARN}"

log "4/6 Copiando el paquete dentro del contenedor de LocalStack"
docker cp "${ZIP_FILE}" "${CONTAINER_NAME}:/tmp/${ZIP_FILE_NAME}"

# AWS_ENDPOINT_URL aqui usa el nombre del servicio Docker Compose ("localstack"),
# NO localhost: la Lambda corre en su propio contenedor (misma red medialert_default
# que LocalStack), y dentro de ese contenedor "localhost" es el contenedor mismo,
# no el de LocalStack. El AWS_ENDPOINT de NestJS en .env no cambia: ese proceso
# corre en la Mac, no en un contenedor.
ENV_VARS="Variables={AWS_REGION=us-east-1,AWS_ENDPOINT_URL=http://localstack:4566,AWS_ACCESS_KEY_ID=test,AWS_SECRET_ACCESS_KEY=test,DYNAMO_TABLE_AUDITORIA=medialert-auditoria,AWS_SNS_TOPIC_ARN=arn:aws:sns:us-east-1:000000000000:medialert-notificaciones}"

if awslocal lambda get-function --function-name "${FUNCTION_NAME}" >/dev/null 2>&1; then
  log "La funcion ${FUNCTION_NAME} ya existe. Actualizando codigo (update-function-code)"
  awslocal lambda update-function-code \
    --function-name "${FUNCTION_NAME}" \
    --zip-file "fileb:///tmp/${ZIP_FILE_NAME}" >/dev/null
  awslocal lambda wait function-updated --function-name "${FUNCTION_NAME}"

  awslocal lambda update-function-configuration \
    --function-name "${FUNCTION_NAME}" \
    --handler "${HANDLER}" \
    --environment "${ENV_VARS}" >/dev/null
  awslocal lambda wait function-updated --function-name "${FUNCTION_NAME}"
  log "Funcion ${FUNCTION_NAME} actualizada correctamente"
else
  log "La funcion ${FUNCTION_NAME} no existe. Creandola (create-function)"
  awslocal lambda create-function \
    --function-name "${FUNCTION_NAME}" \
    --runtime "${RUNTIME}" \
    --handler "${HANDLER}" \
    --role "${ROLE_ARN}" \
    --zip-file "fileb:///tmp/${ZIP_FILE_NAME}" \
    --environment "${ENV_VARS}" >/dev/null
  awslocal lambda wait function-active --function-name "${FUNCTION_NAME}"
  log "Funcion ${FUNCTION_NAME} creada correctamente"
fi

log "5/6 Conectando la cola SQS como trigger (event source mapping)"
MAPPING_UUID=$(awslocal lambda list-event-source-mappings \
  --function-name "${FUNCTION_NAME}" \
  --event-source-arn "${QUEUE_ARN}" \
  --query 'EventSourceMappings[0].UUID' --output text)

if [ "${MAPPING_UUID}" != "None" ] && [ -n "${MAPPING_UUID}" ]; then
  log "El event source mapping ya existe (${MAPPING_UUID}). Ajustando configuracion"
  awslocal lambda update-event-source-mapping \
    --uuid "${MAPPING_UUID}" \
    --batch-size "${BATCH_SIZE}" \
    --function-response-types ReportBatchItemFailures >/dev/null
else
  log "Creando event source mapping (batch-size=${BATCH_SIZE})"
  awslocal lambda create-event-source-mapping \
    --function-name "${FUNCTION_NAME}" \
    --event-source-arn "${QUEUE_ARN}" \
    --batch-size "${BATCH_SIZE}" \
    --function-response-types ReportBatchItemFailures >/dev/null
  log "Event source mapping creado"
fi

log "6/6 Listo. Funciones Lambda disponibles:"
awslocal lambda list-functions --query 'Functions[].FunctionName'
