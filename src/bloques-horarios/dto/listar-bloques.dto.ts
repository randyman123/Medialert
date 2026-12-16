import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { ModalidadAtencion } from '../../common/enums/modalidad-atencion.enum';

export class ListarBloquesDto {
  @ApiPropertyOptional({ enum: ['DISPONIBLE', 'RESERVADO', 'BLOQUEADO'] })
  @IsOptional()
  @IsIn(['DISPONIBLE', 'RESERVADO', 'BLOQUEADO'])
  estado?: 'DISPONIBLE' | 'RESERVADO' | 'BLOQUEADO';

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  medicoId?: number;

  @ApiPropertyOptional({
    enum: [ModalidadAtencion.PRESENCIAL, ModalidadAtencion.TELEMEDICINA],
  })
  @IsOptional()
  @IsIn([ModalidadAtencion.PRESENCIAL, ModalidadAtencion.TELEMEDICINA])
  modalidad?: ModalidadAtencion;

  @ApiPropertyOptional({ example: '2031-01-01' })
  @IsOptional()
  @IsString()
  desde?: string;

  @ApiPropertyOptional({ example: '2031-12-31' })
  @IsOptional()
  @IsString()
  hasta?: string;

  // pagina y limite sin `?`: tras la validación siempre hay un número
  // (1 y 10 si no llegan). Que sean opcionales en la URL lo decide @IsOptional().
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite: number = 10;
}
