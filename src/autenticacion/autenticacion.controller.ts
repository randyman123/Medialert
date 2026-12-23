import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AutenticacionService } from './autenticacion.service';
import { RegistrarDto } from './dto/registrar.dto';
import { LoginDto } from './dto/login.dto';
import { Public } from './public.decorator';

@Controller('autenticacion')
export class AutenticacionController {
  constructor(private readonly servicio: AutenticacionService) {}

  @Post('registrar')
  @Public()
  registrar(@Body() dto: RegistrarDto) {
    return this.servicio.registrar(dto);
  }

  @Post('login')
  @Public()
  @UseGuards(ThrottlerGuard)
  login(@Body() dto: LoginDto) {
    return this.servicio.login(dto);
  }
}
