import { Module } from '@nestjs/common';
import { S3Service } from './s3.service';
import { SqsService } from './sqs.service';
import { SqsConsumerService } from './sqs-consumer.service';

@Module({
  providers: [S3Service, SqsService, SqsConsumerService],
  exports: [S3Service, SqsService],
})
export class AwsModule {}
