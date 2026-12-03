#!/bin/sh
set -eu

# Publica el dato real de la DLQ en CloudWatch (util para get-metric-statistics
# / dashboards). No hace que medialert-dlq-mensajes-visibles transicione de
# estado: el evaluador de alarmas de LocalStack Community no reevalua en el
# tiempo, ver nota en localstack/init/06-create-cloudwatch-alarm.sh.
DLQ_NAME="medialert-archivos-dlq"
CONTAINER_NAME="medialert-localstack"
NAMESPACE="AWS/SQS"
METRIC_NAME="ApproximateNumberOfMessagesVisible"
INTERVAL_SECONDS=15

log() {
  echo "[publicar-metricas-dlq] $1"
}

awslocal() {
  docker exec "${CONTAINER_NAME}" awslocal "$@"
}

log "Publicando ${METRIC_NAME} de ${DLQ_NAME} a CloudWatch cada ${INTERVAL_SECONDS}s (Ctrl+C para detener)"

DLQ_URL=$(awslocal sqs get-queue-url --queue-name "${DLQ_NAME}" --query 'QueueUrl' --output text)

while true; do
  VISIBLES=$(awslocal sqs get-queue-attributes \
    --queue-url "${DLQ_URL}" \
    --attribute-names ApproximateNumberOfMessages \
    --query 'Attributes.ApproximateNumberOfMessages' --output text)

  awslocal cloudwatch put-metric-data \
    --namespace "${NAMESPACE}" \
    --metric-name "${METRIC_NAME}" \
    --dimensions "Name=QueueName,Value=${DLQ_NAME}" \
    --value "${VISIBLES}" \
    --unit Count >/dev/null

  log "Publicado: ${METRIC_NAME}=${VISIBLES}"
  sleep "${INTERVAL_SECONDS}"
done
