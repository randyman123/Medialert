import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AutenticacionService } from './autenticacion.service';
import { AutenticacionController } from './autenticacion.controller';
import { UsuariosModule } from '../usuarios/usuarios.module';
import { Paciente } from '../pacientes/entities/paciente.entity';

@Module({
  imports: [
    UsuariosModule,
    TypeOrmModule.forFeature([Paciente]),
    // 5 intentos por minuto por IP. Solo se aplica donde se usa ThrottlerGuard.
    ThrottlerModule.forRoot({
      throttlers: [{ limit: 5, ttl: 60_000 }],
      errorMessage:
        'Demasiados intentos de inicio de sesión. Espera un minuto y vuelve a intentarlo.',
    }),
  ],
  providers: [AutenticacionService],
  controllers: [AutenticacionController],
})
export class AutenticacionModule {}
