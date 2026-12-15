import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuditoriaService } from './auditoria.service';
import { ListarAuditoriaDto } from './dto/listar-auditoria.dto';
import { JwtGuard } from '../autenticacion/jwt.guard';
import { RolesGuard } from '../autenticacion/roles.guard';
import { Roles } from '../autenticacion/roles.decorator';
import { ROLES_PERSONAL } from '../usuarios/rol-usuario.enum';

@ApiTags('auditoria')
@ApiBearerAuth()
@UseGuards(JwtGuard, RolesGuard)
@Controller('auditoria')
export class AuditoriaController {
  constructor(private readonly servicio: AuditoriaService) {}

  @Get()
  @Roles(...ROLES_PERSONAL)
  listar(@Query() query: ListarAuditoriaDto) {
    return this.servicio.listar(query.limite);
  }
}
