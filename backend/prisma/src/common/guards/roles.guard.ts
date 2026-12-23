import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import type { RoleName } from '../../roles/role.enum.js';
import type { AuthenticatedRequest } from './jwt-auth.guard.js';
import { PrismaService } from '../../prisma/prisma.service.js';

/**
 * Role-based access control. Runs after JwtAuthGuard, so `request.user` is set.
 *
 * The role is looked up from the database on every request rather than trusted
 * from the token, so a role change or a deactivated account takes effect
 * immediately instead of after the access token expires.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<RoleName[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('No authenticated user');
    }

    const dbUser = await this.prisma.client.orm.public.User
      .select('isActive', 'roleId')
      .where({ id: user.sub })
      .first();

    if (!dbUser || !dbUser.isActive) {
      throw new ForbiddenException('Account is inactive');
    }

    const role = await this.prisma.client.orm.public.Role
      .select('name')
      .where({ id: dbUser.roleId })
      .first();

    if (!role || !requiredRoles.includes(role.name as RoleName)) {
      throw new ForbiddenException('Insufficient permissions');
    }

    return true;
  }
}
