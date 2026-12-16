import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { BloquesHorariosService } from './bloques-horarios.service';
import { CreateBloquesHorarioDto } from './dto/create-bloques-horario.dto';
import { ListarBloquesDto } from './dto/listar-bloques.dto';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { JwtGuard } from '../autenticacion/jwt.guard';
import { Roles } from '../autenticacion/roles.decorator';
import { RolesGuard } from '../autenticacion/roles.guard';
import { Public } from '../autenticacion/public.decorator';
import { ROLES_PERSONAL } from '../usuarios/rol-usuario.enum';

@ApiTags('bloques-horarios')
@Controller('bloques-horarios')
export class BloquesHorariosController {
  constructor(private readonly servicio: BloquesHorariosService) {}

  @Post()
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Crear bloque horario',
    description: 'Disponible solo para ADMIN y RECEPCION',
  })
  @UseGuards(JwtGuard, RolesGuard)
  @Roles(...ROLES_PERSONAL)
  crear(@Body() dto: CreateBloquesHorarioDto) {
    return this.servicio.create(dto);
  }

  @Get()
  @Public()
  @ApiQuery({ name: 'estado', required: false })
  @ApiQuery({ name: 'medicoId', required: false })
  @ApiQuery({ name: 'desde', required: false })
  @ApiQuery({ name: 'hasta', required: false })
  @ApiQuery({
    name: 'modalidad',
    required: false,
    enum: ['PRESENCIAL', 'TELEMEDICINA'],
  })
  @ApiQuery({ name: 'pagina', required: false })
  @ApiQuery({ name: 'limite', required: false })
  listar(@Query() query: ListarBloquesDto) {
    return this.servicio.findAll(query);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(JwtGuard, RolesGuard)
  @Roles(...ROLES_PERSONAL)
  eliminar(@Param('id', ParseIntPipe) id: number) {
    return this.servicio.remove(id);
  }
}
