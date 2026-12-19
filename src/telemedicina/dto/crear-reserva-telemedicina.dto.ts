import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class CrearReservaTelemedicinaDto {
  @Type(() => Number)
  @IsInt()
  bloqueHorarioId!: number;

  @IsString()
  @MinLength(3)
  motivo!: string;

  @IsOptional()
  @IsBoolean()
  generarSalaAutomaticamente?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(3)
  observaciones?: string;
}
