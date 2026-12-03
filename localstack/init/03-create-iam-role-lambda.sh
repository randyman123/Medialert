#!/bin/sh
set -eu

ROLE_NAME="medialert-lambda-procesar-archivo-role"
POLICY_NAME="medialert-lambda-procesar-archivo-policy"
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

log "Inicializando role IAM para la Lambda en región ${AWS_REGION}"

TRUST_POLICY_FILE=$(mktemp)
cat > "${TRUST_POLICY_FILE}" <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "lambda.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF

PERMISSIONS_POLICY_FILE=$(mktemp)
cat > "${PERMISSIONS_POLICY_FILE}" <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ConsumirColaArchivos",
      "Effect": "Allow",
      "Action": [
        "sqs:ReceiveMessage",
        "sqs:DeleteMessage",
        "sqs:GetQueueAttributes"
      ],
      "Resource": "arn:aws:sqs:us-east-1:000000000000:medialert-archivos-queue"
    },
    {
      "Sid": "EscribirAuditoria",
      "Effect": "Allow",
      "Action": "dynamodb:PutItem",
      "Resource": "arn:aws:dynamodb:us-east-1:000000000000:table/medialert-auditoria"
    },
    {
      "Sid": "LogsLambda",
      "Effect": "Allow",
      "Action": [
        "logs:CreateLogGroup",
        "logs:CreateLogStream",
        "logs:PutLogEvents"
      ],
      "Resource": "arn:aws:logs:us-east-1:000000000000:log-group:/aws/lambda/procesar-archivo-clinico:*"
    },
    {
      "Sid": "PublicarNotificaciones",
      "Effect": "Allow",
      "Action": "sns:Publish",
      "Resource": "arn:aws:sns:us-east-1:000000000000:medialert-notificaciones"
    }
  ]
}
EOF

if ${AWS_CMD} iam get-role --role-name "${ROLE_NAME}" >/dev/null 2>&1; then
  log "El role ${ROLE_NAME} ya existe. No se crea nuevamente."
else
  log "Creando role ${ROLE_NAME}"
  ${AWS_CMD} iam create-role \
    --role-name "${ROLE_NAME}" \
    --assume-role-policy-document "file://${TRUST_POLICY_FILE}"
  log "Role ${ROLE_NAME} creado correctamente"
fi

log "Adjuntando policy inline ${POLICY_NAME}"
${AWS_CMD} iam put-role-policy \
  --role-name "${ROLE_NAME}" \
  --policy-name "${POLICY_NAME}" \
  --policy-document "file://${PERMISSIONS_POLICY_FILE}"

rm -f "${TRUST_POLICY_FILE}" "${PERMISSIONS_POLICY_FILE}"

log "Roles disponibles actualmente:"
${AWS_CMD} iam list-roles --query 'Roles[].RoleName'
