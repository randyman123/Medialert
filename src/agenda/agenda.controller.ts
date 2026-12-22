import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { AgendaService } from './agenda.service';
import { Public } from '../autenticacion/public.decorator';

@ApiTags('agenda')
@Controller('agenda')
export class AgendaController {
  constructor(private readonly agendaService: AgendaService) {}

  @Get()
  @Public()
  @ApiQuery({ name: 'medicoId', required: true, example: 1 })
  @ApiQuery({ name: 'fecha', required: true, example: '2026-03-16' })
  obtenerAgenda(
    @Query('medicoId', ParseIntPipe) medicoId: number,
    @Query('fecha') fecha: string,
  ) {
    return this.agendaService.obtenerAgenda(medicoId, fecha);
  }
}
