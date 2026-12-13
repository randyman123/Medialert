import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { JwtGuard } from '../autenticacion/jwt.guard';
import { Roles } from '../autenticacion/roles.decorator';
import { RolesGuard } from '../autenticacion/roles.guard';
import { Public } from '../autenticacion/public.decorator';
import { ROLES_PERSONAL } from '../usuarios/rol-usuario.enum';
import { CentrosMedicosService } from './centros-medicos.service';
import { CrearCentroMedicoDto } from './dto/crear-centro-medico.dto';
import { ActualizarCentroMedicoDto } from './dto/actualizar-centro-medico.dto';

@Controller('centros-medicos')
export class CentrosMedicosController {
  constructor(private readonly servicio: CentrosMedicosService) {}

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @Roles(...ROLES_PERSONAL)
  crear(@Body() dto: CrearCentroMedicoDto) {
    return this.servicio.crear(dto);
  }

  @Get()
  @Public()
  listar() {
    return this.servicio.listar();
  }

  @Get(':id')
  @Public()
  obtener(@Param('id') id: string) {
    return this.servicio.obtener(Number(id));
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @Roles(...ROLES_PERSONAL)
  actualizar(@Param('id') id: string, @Body() dto: ActualizarCentroMedicoDto) {
    return this.servicio.actualizar(Number(id), dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @Roles(...ROLES_PERSONAL)
  eliminar(@Param('id') id: string) {
    return this.servicio.eliminar(Number(id));
  }
}
