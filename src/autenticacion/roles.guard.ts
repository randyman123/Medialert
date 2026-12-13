import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';
import { RolUsuario } from '../usuarios/rol-usuario.enum';
import { JwtUsuario } from './jwt.guard';
import { IS_PUBLIC_KEY } from './public.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const roles = this.reflector.getAllAndOverride<RolUsuario[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);

    // Negar por defecto: una ruta sin @Roles no la usa nadie hasta que los declare.
    if (!roles?.length) {
      throw new ForbiddenException('Ruta sin roles declarados');
    }

    const req = ctx.switchToHttp().getRequest();
    const usuario = req.usuario as JwtUsuario | undefined;

    if (!usuario) throw new ForbiddenException('No autenticado');

    if (!roles.includes(usuario.rol)) {
      throw new ForbiddenException('Rol insuficiente');
    }

    return true;
  }
}
