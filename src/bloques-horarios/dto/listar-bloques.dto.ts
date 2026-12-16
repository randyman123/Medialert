import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { ModalidadAtencion } from '../../common/enums/modalidad-atencion.enum';

export class ListarBloquesDto {
  @IsOptional()
  @IsIn(['DISPONIBLE', 'RESERVADO', 'BLOQUEADO'])
  estado?: 'DISPONIBLE' | 'RESERVADO' | 'BLOQUEADO';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  medicoId?: number;

  @IsOptional()
  @IsIn([ModalidadAtencion.PRESENCIAL, ModalidadAtencion.TELEMEDICINA])
  modalidad?: ModalidadAtencion;

  @IsOptional()
  @IsString()
  desde?: string;

  @IsOptional()
  @IsString()
  hasta?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite?: number = 10;
}
