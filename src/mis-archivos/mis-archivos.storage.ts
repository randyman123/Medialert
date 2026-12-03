import { BadRequestException } from '@nestjs/common';
import { memoryStorage } from 'multer';
import {
  MAX_TAMANO_ARCHIVO_BYTES,
  TIPOS_MIME_PERMITIDOS,
} from './mis-archivos.constants';

export const misArchivosMulterOptions = {
  storage: memoryStorage(),
  limits: {
    fileSize: MAX_TAMANO_ARCHIVO_BYTES,
  },
  fileFilter: (
    _req: unknown,
    file: { mimetype: string },
    callback: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    if (!TIPOS_MIME_PERMITIDOS.has(file.mimetype)) {
      callback(new BadRequestException('Tipo de archivo no permitido'), false);
      return;
    }

    callback(null, true);
  },
};
