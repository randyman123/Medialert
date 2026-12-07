import { ConfigService } from '@nestjs/config';
import { S3Service } from './s3.service';

function crearConfig(variables: Record<string, string>): ConfigService {
  return {
    get: (nombre: string) => variables[nombre],
  } as unknown as ConfigService;
}

describe('S3Service', () => {
  it('se construye sin lanzar error cuando no hay variables AWS', () => {
    const config = crearConfig({});

    expect(() => new S3Service(config)).not.toThrow();
  });
});
