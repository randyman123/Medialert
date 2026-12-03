#!/bin/sh
set -eu

FUNCTION_NAME="consultar-auditoria-clinica"
ROLE_NAME="medialert-lambda-consultar-auditoria-role"
API_NAME="medialert-api"
CONTAINER_NAME="medialert-localstack"
HANDLER="aws/lambda/consultar-auditoria.handler"
RUNTIME="nodejs20.x"

PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BUILD_DIR="${PROJECT_ROOT}/build/lambda-consultar-auditoria"
ZIP_FILE="${PROJECT_ROOT}/build/lambda-consultar-auditoria.zip"
ZIP_FILE_NAME="$(basename "${ZIP_FILE}")"

log() {
  echo "[deploy-lambda-consultar-auditoria] $1"
}

awslocal() {
  docker exec "${CONTAINER_NAME}" awslocal "$@"
}

log "1/5 Compilando proyecto (npm run build)"
(cd "${PROJECT_ROOT}" && npm run build >/dev/null)

log "2/5 Empaquetando handler + dependencias de produccion que usa"
DYNAMODB_VERSION=$(node -p "require('${PROJECT_ROOT}/package.json').dependencies['@aws-sdk/client-dynamodb']")

rm -rf "${BUILD_DIR}"
mkdir -p "${BUILD_DIR}/aws/lambda"
cp "${PROJECT_ROOT}/dist/aws/lambda/consultar-auditoria.js" "${BUILD_DIR}/aws/lambda/"

cat > "${BUILD_DIR}/package.json" <<EOF
{
  "name": "lambda-consultar-auditoria",
  "private": true,
  "dependencies": {
    "@aws-sdk/client-dynamodb": "${DYNAMODB_VERSION}"
  }
}
EOF

(cd "${BUILD_DIR}" && npm install --omit=dev --no-audit --no-fund --silent)

rm -f "${ZIP_FILE}"
(cd "${BUILD_DIR}" && zip -rq "${ZIP_FILE}" .)
log "Paquete generado: ${ZIP_FILE} ($(du -h "${ZIP_FILE}" | cut -f1))"

log "3/5 Resolviendo ARN del role IAM"
ROLE_ARN=$(awslocal iam get-role \
  --role-name "${ROLE_NAME}" --query 'Role.Arn' --output text)
log "Role: ${ROLE_ARN}"

log "4/5 Copiando el paquete dentro del contenedor de LocalStack"
docker cp "${ZIP_FILE}" "${CONTAINER_NAME}:/tmp/${ZIP_FILE_NAME}"

ENV_VARS="Variables={AWS_REGION=us-east-1,AWS_ENDPOINT_URL=http://localstack:4566,AWS_ACCESS_KEY_ID=test,AWS_SECRET_ACCESS_KEY=test,DYNAMO_TABLE_AUDITORIA=medialert-auditoria}"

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

log "5/5 Autorizando a API Gateway a invocar esta Lambda (resource policy)"
# LocalStack no hace cumplir esto (la integracion ya funciona sin este permiso,
# lo confirmamos en pruebas), pero en AWS real es obligatorio - se deja para que
# la infraestructura sea correcta tal cual se desplegaria de verdad.
API_ID=$(awslocal apigateway get-rest-apis \
  --query "items[?name=='${API_NAME}'].id | [0]" --output text)

if [ "${API_ID}" = "None" ] || [ -z "${API_ID}" ]; then
  log "Aviso: no se encontro el REST API ${API_NAME} todavia - corre 09-create-api-gateway.sh primero"
else
  SOURCE_ARN="arn:aws:execute-api:us-east-1:000000000000:${API_ID}/*/GET/auditoria/*"
  if awslocal lambda get-policy --function-name "${FUNCTION_NAME}" 2>/dev/null | grep -q "apigateway-invoke"; then
    log "El permiso apigateway-invoke ya existe. No se agrega nuevamente."
  else
    awslocal lambda add-permission \
      --function-name "${FUNCTION_NAME}" \
      --statement-id apigateway-invoke \
      --action lambda:InvokeFunction \
      --principal apigateway.amazonaws.com \
      --source-arn "${SOURCE_ARN}" >/dev/null
    log "Permiso agregado (source-arn: ${SOURCE_ARN})"
  fi
  log "URL: http://localhost:4566/restapis/${API_ID}/prod/_user_request_/auditoria/{archivoId}"
fi

log "Listo. Funciones Lambda disponibles:"
awslocal lambda list-functions --query 'Functions[].FunctionName'
