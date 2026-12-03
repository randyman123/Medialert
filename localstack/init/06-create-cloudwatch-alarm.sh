#!/bin/sh
set -eu

# LIMITACION CONOCIDA (LocalStack Community 3.8.1): el evaluador de esta alarma
# no reevalua en el tiempo. Calcula el StateValue una sola vez, al momento del
# put-metric-alarm, con datapoints sinteticos - no vuelve a mirar la metrica
# aunque scripts/publicar-metricas-dlq.sh le mande datos reales despues.
# Confirmado empiricamente: StateUpdatedTimestamp queda congelado en el
# instante de creacion pase lo que pase con la cola real. La config de abajo
# es la misma que usarias en AWS real o en LocalStack Pro (ahi si evaluaria
# en vivo) - se deja como referencia arquitectonica, no como demo funcional
# de transicion de estado en este entorno.
ALARM_NAME="medialert-dlq-mensajes-visibles"
DLQ_NAME="medialert-archivos-dlq"
NAMESPACE="AWS/SQS"
METRIC_NAME="ApproximateNumberOfMessagesVisible"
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

log "Inicializando alarma CloudWatch sobre ${DLQ_NAME}"

${AWS_CMD} cloudwatch put-metric-alarm \
  --alarm-name "${ALARM_NAME}" \
  --alarm-description "Hay mensajes en la DLQ de archivos clinicos - requiere revision manual" \
  --namespace "${NAMESPACE}" \
  --metric-name "${METRIC_NAME}" \
  --dimensions "Name=QueueName,Value=${DLQ_NAME}" \
  --statistic Maximum \
  --period 60 \
  --evaluation-periods 1 \
  --threshold 0 \
  --comparison-operator GreaterThanThreshold \
  --treat-missing-data notBreaching \
  --region "${AWS_REGION}"

log "Alarma ${ALARM_NAME} aplicada (put-metric-alarm crea o actualiza, no hace falta chequeo previo)."
log "Estado actual:"
${AWS_CMD} cloudwatch describe-alarms \
  --alarm-names "${ALARM_NAME}" \
  --query 'MetricAlarms[0].{Nombre:AlarmName,Estado:StateValue,Razon:StateReason}'
