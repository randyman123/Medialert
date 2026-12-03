import { DynamoDBClient, QueryCommand } from '@aws-sdk/client-dynamodb';
import type { APIGatewayProxyHandler, APIGatewayProxyResult } from 'aws-lambda';

const tablaAuditoria = process.env.DYNAMO_TABLE_AUDITORIA ?? 'medialert-auditoria';

const dynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION,
  endpoint: process.env.AWS_ENDPOINT_URL,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? 'test',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? 'test',
  },
});

export const handler: APIGatewayProxyHandler = async (
  event,
): Promise<APIGatewayProxyResult> => {
  const archivoId = event.pathParameters?.archivoId;

  if (!archivoId) {
    return {
      statusCode: 400,
      body: JSON.stringify({ mensaje: 'Falta el parametro archivoId' }),
    };
  }

  const respuesta = await dynamoClient.send(
    new QueryCommand({
      TableName: tablaAuditoria,
      KeyConditionExpression: 'archivoId = :archivoId',
      ExpressionAttributeValues: {
        ':archivoId': { S: archivoId },
      },
    }),
  );

  if (!respuesta.Items || respuesta.Items.length === 0) {
    return {
      statusCode: 404,
      body: JSON.stringify({
        mensaje: `No hay auditoria para el archivo ${archivoId}`,
      }),
    };
  }

  const items = respuesta.Items.map((item) => ({
    archivoId: item.archivoId?.S,
    timestamp: item.timestamp?.S,
    tipo: item.tipo?.S,
    pacienteId: item.pacienteId?.S,
    rutaRelativa: item.rutaRelativa?.S,
  }));

  return {
    statusCode: 200,
    body: JSON.stringify(items),
  };
};
