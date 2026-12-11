import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PacientesService } from './pacientes.service';
import { PaginacionDto } from '../common/dto/paginacion.dto';
import { JwtGuard } from '../autenticacion/jwt.guard';
import { RolesGuard } from '../autenticacion/roles.guard';
import { Roles } from '../autenticacion/roles.decorator';
import { RolUsuario } from '../usuarios/rol-usuario.enum';

@ApiTags('pacientes')
@ApiBearerAuth()
@UseGuards(JwtGuard, RolesGuard)
@Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
@Controller('pacientes')
export class PacientesController {
  constructor(private readonly pacientesService: PacientesService) {}

  @ApiQuery({ name: 'pagina', required: false, example: 1 })
  @ApiQuery({ name: 'limite', required: false, example: 10 })
  @Get()
  listar(@Query() paginacionDto: PaginacionDto) {
    return this.pacientesService.listar(paginacionDto);
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.pacientesService.findOne(id);
  }
}
