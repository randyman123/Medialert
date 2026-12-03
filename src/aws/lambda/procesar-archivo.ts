import { DynamoDBClient, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import type {
  SQSBatchItemFailure,
  SQSBatchResponse,
  SQSHandler,
  SQSRecord,
} from 'aws-lambda';
import type { ArchivoSubidoMensaje } from '../interfaces/archivo-subido-mensaje.interface';

const tablaAuditoria = process.env.DYNAMO_TABLE_AUDITORIA ?? 'medialert-auditoria';
const topicNotificaciones = process.env.AWS_SNS_TOPIC_ARN ?? '';

const credentials = {
  accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? 'test',
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? 'test',
};

const dynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION,
  endpoint: process.env.AWS_ENDPOINT_URL,
  credentials,
});

const snsClient = new SNSClient({
  region: process.env.AWS_REGION,
  endpoint: process.env.AWS_ENDPOINT_URL,
  credentials,
});

export const handler: SQSHandler = async (event): Promise<SQSBatchResponse> => {
  const batchItemFailures: SQSBatchItemFailure[] = [];

  for (const record of event.Records) {
    try {
      await procesarRegistro(record);
    } catch (error) {
      console.error(
        `Error al procesar el mensaje ${record.messageId}: ${
          error instanceof Error ? error.message : 'Error desconocido'
        }`,
      );
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }

  return { batchItemFailures };
};

async function procesarRegistro(record: SQSRecord): Promise<void> {
  const mensaje: ArchivoSubidoMensaje = JSON.parse(record.body);

  await dynamoClient.send(
    new PutItemCommand({
      TableName: tablaAuditoria,
      Item: {
        archivoId: { S: mensaje.archivoId },
        timestamp: { S: mensaje.fecha },
        tipo: { S: mensaje.tipo },
        pacienteId: { S: mensaje.pacienteId },
        rutaRelativa: { S: mensaje.rutaRelativa },
      },
    }),
  );

  await snsClient.send(
    new PublishCommand({
      TopicArn: topicNotificaciones,
      Subject: 'Archivo clinico procesado',
      Message: JSON.stringify({
        archivoId: mensaje.archivoId,
        tipo: mensaje.tipo,
        pacienteId: mensaje.pacienteId,
      }),
    }),
  );
}
