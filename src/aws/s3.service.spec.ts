import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Service } from './s3.service';

function crearConfig(variables: Record<string, string>): ConfigService {
  return {
    get: (nombre: string) => variables[nombre],
  } as unknown as ConfigService;
}

describe('S3Service', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('se construye sin lanzar error cuando no hay variables AWS', () => {
    const config = crearConfig({});

    expect(() => new S3Service(config)).not.toThrow();
  });

  it('avisa en el log que S3 está desactivado y qué variables faltan', () => {
    const avisos = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    new S3Service(crearConfig({}));

    expect(avisos).toHaveBeenCalledTimes(1);
    const mensaje = String(avisos.mock.calls[0][0]);
    expect(mensaje).toContain('S3 desactivado');
    expect(mensaje).toContain('AWS_REGION');
    expect(mensaje).toContain('AWS_ACCESS_KEY_ID');
    expect(mensaje).toContain('AWS_SECRET_ACCESS_KEY');
    expect(mensaje).toContain('AWS_S3_BUCKET');
  });

  it('trata una configuración a medias como desactivado', () => {
    const avisos = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const config = crearConfig({
      AWS_REGION: 'us-east-1',
      AWS_S3_BUCKET: 'bucket-de-prueba',
    });

    expect(() => new S3Service(config)).not.toThrow();

    expect(avisos).toHaveBeenCalledTimes(1);
    const mensaje = String(avisos.mock.calls[0][0]);
    expect(mensaje).toContain('S3 desactivado');
    expect(mensaje).toContain('AWS_ACCESS_KEY_ID');
    expect(mensaje).toContain('AWS_SECRET_ACCESS_KEY');
    expect(mensaje).not.toContain('AWS_REGION');
    expect(mensaje).not.toContain('AWS_S3_BUCKET');
  });

  it('responde 503 al subir un archivo si S3 está desactivado', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const servicio = new S3Service(crearConfig({}));
    const archivo = {
      originalname: 'informe.pdf',
      mimetype: 'application/pdf',
      size: 4,
      buffer: Buffer.from('test'),
    };

    await expect(servicio.uploadFile(archivo)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it.each([
    ['listFiles', (servicio: S3Service) => servicio.listFiles()],
    ['getFile', (servicio: S3Service) => servicio.getFile('informe.pdf')],
    ['deleteFile', (servicio: S3Service) => servicio.deleteFile('informe.pdf')],
  ])(
    'responde 503 en %s si S3 está desactivado',
    async (_nombre, operacion) => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const servicio = new S3Service(crearConfig({}));

      await expect(operacion(servicio)).rejects.toThrow(
        ServiceUnavailableException,
      );
    },
  );
});
