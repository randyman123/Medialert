import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { access, readFile, unlink } from 'fs/promises';
import { extname, join } from 'path';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Repository } from 'typeorm';
import { JwtUsuario } from '../autenticacion/jwt.guard';
import { S3Service } from '../aws/s3.service';
import type { UploadedBinaryFile } from '../aws/interfaces/uploaded-binary-file.interface';
import { Paciente } from '../pacientes/entities/paciente.entity';
import { Usuario } from '../usuarios/entities/usuario.entity';
import { RolUsuario } from '../usuarios/rol-usuario.enum';
import { SubirMiArchivoDto } from './dto/subir-mi-archivo.dto';
import { MisArchivo } from './entities/mis-archivo.entity';
import { DIRECTORIO_BASE_MIS_ARCHIVOS } from './mis-archivos.constants';
import { SqsService } from '../aws/sqs.service';

@Injectable()
export class MisArchivosService {
  private readonly logger = new Logger(MisArchivosService.name);

  constructor(
    private readonly eventEmitter: EventEmitter2,
    private readonly sqsService: SqsService,
    private readonly s3Service: S3Service,
    @InjectRepository(MisArchivo)
    private readonly archivosRepo: Repository<MisArchivo>,
    @InjectRepository(Paciente)
    private readonly pacientesRepo: Repository<Paciente>,
    @InjectRepository(Usuario)
    private readonly usuariosRepo: Repository<Usuario>,
  ) {}

  async subir(
    dto: SubirMiArchivoDto,
    file: UploadedBinaryFile,
    usuario: JwtUsuario,
  ) {
    if (!file) {
      throw new BadRequestException('Debe adjuntar un archivo');
    }

    const paciente = await this.buscarPacientePorUsuario(usuario.id);
    const usuarioCreador = await this.buscarUsuario(usuario.id);
    const nombreInterno = this.construirNombreInterno(file.originalname);
    const objectKey = `pacientes/${paciente.id}/${nombreInterno}`;

    await this.s3Service.uploadFile(file, objectKey);

    try {
      const archivo = this.archivosRepo.create({
        nombreOriginal: file.originalname,
        nombreInterno,
        rutaRelativa: objectKey,
        tipoMime: file.mimetype,
        tamano: file.size,
        categoria: dto.categoria,
        paciente,
        usuarioCreador,
      });

      const guardado = await this.archivosRepo.save(archivo);

      this.eventEmitter.emit('archivo.subido', {
        archivoId: guardado.id,
        pacienteId: paciente.id,
        usuarioId: usuario.id,
        rol: usuario.rol,
        categoria: guardado.categoria,
        nombreOriginal: guardado.nombreOriginal,
      });

      await this.notificarArchivoSubido(guardado);

      return this.mapearArchivo(guardado);
    } catch (error) {
      await this.eliminarObjetoSiExiste(objectKey);
      throw error;
    }
  }

  async listarMisArchivos(usuario: JwtUsuario) {
    const paciente = await this.buscarPacientePorUsuario(usuario.id);

    const archivos = await this.archivosRepo.find({
      where: { paciente: { id: paciente.id } },
      relations: { paciente: true, usuarioCreador: true },
      order: { fechaSubida: 'DESC', id: 'DESC' },
    });

    return archivos.map((archivo) => this.mapearArchivo(archivo));
  }

  async listarArchivosDePaciente(pacienteId: number) {
    await this.buscarPacientePorId(pacienteId);

    const archivos = await this.archivosRepo.find({
      where: { paciente: { id: pacienteId } },
      relations: { paciente: true, usuarioCreador: true },
      order: { fechaSubida: 'DESC', id: 'DESC' },
    });

    return archivos.map((archivo) => this.mapearArchivo(archivo));
  }

  async obtenerDetalle(id: number, usuario: JwtUsuario) {
    const archivo = await this.buscarArchivoPorId(id);
    await this.validarAcceso(archivo, usuario);

    return this.mapearArchivo(archivo);
  }

  async obtenerDescarga(id: number, usuario: JwtUsuario) {
    const archivo = await this.buscarArchivoPorId(id);
    await this.validarAcceso(archivo, usuario);

    try {
      const contenido = await this.s3Service.getFile(archivo.rutaRelativa);

      return {
        body: contenido.body,
        nombreOriginal: archivo.nombreOriginal,
        tipoMime: archivo.tipoMime,
      };
    } catch (error) {
      if (!(error instanceof NotFoundException)) {
        throw error;
      }

      const contenidoLocal = await this.obtenerArchivoLocalLegado(archivo);
      if (!contenidoLocal) {
        throw error;
      }

      return contenidoLocal;
    }
  }

  async eliminarPropio(id: number, usuario: JwtUsuario) {
    const archivo = await this.buscarArchivoPorId(id);

    if (usuario.rol !== RolUsuario.PACIENTE) {
      throw new ForbiddenException('Solo pacientes pueden eliminar archivos');
    }

    const pacienteAutenticado = await this.buscarPacientePorUsuario(usuario.id);

    if (archivo.paciente.id !== pacienteAutenticado.id) {
      throw new ForbiddenException('No autorizado para acceder a este archivo');
    }

    const eliminadoS3 = await this.eliminarObjetoSiExiste(archivo.rutaRelativa);
    if (!eliminadoS3) {
      await this.eliminarArchivoLocalLegadoSiExiste(archivo);
    }

    await this.archivosRepo.remove(archivo);

    this.eventEmitter.emit('archivo.eliminado', {
      archivoId: archivo.id,
      pacienteId: archivo.paciente.id,
      usuarioId: usuario.id,
      rol: usuario.rol,
      categoria: archivo.categoria,
      nombreOriginal: archivo.nombreOriginal,
    });

    return { mensaje: 'Archivo eliminado correctamente' };
  }

  private async buscarPacientePorUsuario(usuarioId: number) {
    const paciente = await this.pacientesRepo.findOne({
      where: { usuario: { id: usuarioId } },
      relations: { usuario: true },
    });

    if (!paciente) {
      throw new NotFoundException('Paciente no encontrado');
    }

    return paciente;
  }

  private async buscarPacientePorId(id: number) {
    const paciente = await this.pacientesRepo.findOne({
      where: { id },
      relations: { usuario: true },
    });

    if (!paciente) {
      throw new NotFoundException('Paciente no encontrado');
    }

    return paciente;
  }

  private async buscarUsuario(id: number) {
    const usuario = await this.usuariosRepo.findOne({ where: { id } });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return usuario;
  }

  private async buscarArchivoPorId(id: number) {
    const archivo = await this.archivosRepo.findOne({
      where: { id },
      relations: { paciente: { usuario: true }, usuarioCreador: true },
    });

    if (!archivo) {
      throw new NotFoundException('Archivo no encontrado');
    }

    return archivo;
  }

  private async validarAcceso(archivo: MisArchivo, usuario: JwtUsuario) {
    if (
      usuario.rol === RolUsuario.ADMIN ||
      usuario.rol === RolUsuario.RECEPCION
    ) {
      return;
    }

    if (usuario.rol !== RolUsuario.PACIENTE) {
      throw new ForbiddenException('No autorizado para acceder a este archivo');
    }

    const pacienteAutenticado = await this.buscarPacientePorUsuario(usuario.id);

    if (archivo.paciente.id !== pacienteAutenticado.id) {
      throw new ForbiddenException('No autorizado para acceder a este archivo');
    }
  }

  private construirNombreInterno(nombreOriginal: string) {
    const extension = extname(nombreOriginal).toLowerCase();
    const nombreBase = nombreOriginal.slice(
      0,
      nombreOriginal.length - extension.length || nombreOriginal.length,
    );
    const nombreSeguro = nombreBase
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    const fallback = nombreSeguro || 'archivo';

    return `${randomUUID()}-${fallback}${extension}`;
  }

  private async notificarArchivoSubido(archivo: MisArchivo) {
    try {
      await this.sqsService.enviarMensaje({
        tipo: 'ARCHIVO_CLINICO_SUBIDO',
        archivoId: archivo.id,
        pacienteId: archivo.paciente.id,
        rutaRelativa: archivo.rutaRelativa,
        fecha: archivo.fechaSubida,
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo enviar el mensaje SQS para el archivo ${archivo.id}: ${
          error instanceof Error ? error.message : 'Error desconocido'
        }`,
      );
    }
  }

  private async eliminarObjetoSiExiste(key: string) {
    try {
      await this.s3Service.deleteFile(key);
      return true;
    } catch (error) {
      if (
        error instanceof NotFoundException &&
        error.message.includes('No existe un archivo con la clave')
      ) {
        return false;
      }

      throw error;
    }
  }

  private async obtenerArchivoLocalLegado(archivo: MisArchivo) {
    const rutaAbsoluta = join(
      process.cwd(),
      DIRECTORIO_BASE_MIS_ARCHIVOS,
      archivo.rutaRelativa,
    );

    try {
      await access(rutaAbsoluta);
      const body = await readFile(rutaAbsoluta);

      return {
        body,
        nombreOriginal: archivo.nombreOriginal,
        tipoMime: archivo.tipoMime,
      };
    } catch {
      return null;
    }
  }

  private async eliminarArchivoLocalLegadoSiExiste(archivo: MisArchivo) {
    const rutaAbsoluta = join(
      process.cwd(),
      DIRECTORIO_BASE_MIS_ARCHIVOS,
      archivo.rutaRelativa,
    );

    try {
      await unlink(rutaAbsoluta);
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }

  private mapearArchivo(archivo: MisArchivo) {
    return {
      id: archivo.id,
      nombreOriginal: archivo.nombreOriginal,
      nombreInterno: archivo.nombreInterno,
      rutaRelativa: archivo.rutaRelativa,
      tipoMime: archivo.tipoMime,
      tamano: archivo.tamano,
      categoria: archivo.categoria,
      fechaSubida: archivo.fechaSubida,
      pacienteId: archivo.paciente.id,
      usuarioCreadorId: archivo.usuarioCreador.id,
    };
  }
}
