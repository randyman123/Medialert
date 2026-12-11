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
import { JwtGuard } from '../autenticacion/jwt.guard';
import { CentrosMedicosService } from './centros-medicos.service';
import { CrearCentroMedicoDto } from './dto/crear-centro-medico.dto';
import { ActualizarCentroMedicoDto } from './dto/actualizar-centro-medico.dto';

@Controller('centros-medicos')
export class CentrosMedicosController {
  constructor(private readonly servicio: CentrosMedicosService) {}

  @Post()
  @UseGuards(JwtGuard)
  crear(@Body() dto: CrearCentroMedicoDto) {
    return this.servicio.crear(dto);
  }

  @Get()
  listar() {
    return this.servicio.listar();
  }

  @Get(':id')
  obtener(@Param('id') id: string) {
    return this.servicio.obtener(Number(id));
  }

  @Patch(':id')
  @UseGuards(JwtGuard)
  actualizar(@Param('id') id: string, @Body() dto: ActualizarCentroMedicoDto) {
    return this.servicio.actualizar(Number(id), dto);
  }

  @Delete(':id')
  @UseGuards(JwtGuard)
  eliminar(@Param('id') id: string) {
    return this.servicio.eliminar(Number(id));
  }
}
