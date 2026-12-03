import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteMessageCommand,
  Message,
  ReceiveMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';

@Injectable()
export class SqsConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SqsConsumerService.name);
  private readonly client: SQSClient;
  private readonly queueUrl: string;
  private readonly habilitado: boolean;
  private detenido = false;

  constructor(private readonly configService: ConfigService) {
    this.queueUrl = this.configService.get<string>('AWS_SQS_QUEUE_URL') ?? '';
    this.habilitado =
      this.configService.get<string>('AWS_SQS_CONSUMER_ENABLED') === 'true';

    this.client = new SQSClient({
      region: this.configService.get<string>('AWS_REGION'),
      endpoint: this.configService.get<string>('AWS_ENDPOINT'),
      credentials: {
        accessKeyId:
          this.configService.get<string>('AWS_ACCESS_KEY_ID') ?? 'test',
        secretAccessKey:
          this.configService.get<string>('AWS_SECRET_ACCESS_KEY') ?? 'test',
      },
    });
  }

  onModuleInit() {
    if (!this.habilitado) {
      this.logger.log(
        'Consumidor SQS deshabilitado (AWS_SQS_CONSUMER_ENABLED=false)',
      );
      return;
    }

    this.logger.log(`Consumidor SQS escuchando la cola: ${this.queueUrl}`);
    void this.escucharCola();
  }

  onModuleDestroy() {
    this.detenido = true;
  }

  private async escucharCola() {
    while (!this.detenido) {
      try {
        const respuesta = await this.client.send(
          new ReceiveMessageCommand({
            QueueUrl: this.queueUrl,
            MaxNumberOfMessages: 5,
            WaitTimeSeconds: 10,
          }),
        );

        for (const mensaje of respuesta.Messages ?? []) {
          await this.procesarMensaje(mensaje);
        }
      } catch (error) {
        this.logger.error(
          `Error al recibir mensajes de SQS: ${
            error instanceof Error ? error.message : 'Error desconocido'
          }`,
        );
      }
    }
  }

  // Este método concentra el "trabajo" del consumidor: es el bloque de código
  // que luego se moverá tal cual al handler de una Lambda con SQS como trigger.
  private async procesarMensaje(mensaje: Message) {
    if (!mensaje.Body || !mensaje.ReceiptHandle) {
      return;
    }

    this.logger.log(`Mensaje recibido de SQS: ${mensaje.Body}`);

    await this.client.send(
      new DeleteMessageCommand({
        QueueUrl: this.queueUrl,
        ReceiptHandle: mensaje.ReceiptHandle,
      }),
    );
  }
}
