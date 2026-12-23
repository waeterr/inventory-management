import { SetMetadata } from '@nestjs/common';
import type { RoleName } from '../../roles/role.enum.js';

export const ROLES_KEY = 'roles';

/**
 * Restricts an endpoint to the given roles. Enforced server-side by RolesGuard.
 * Roles are matched by name from the `roles` table (seeded, not hardcoded data).
 */
export const Roles = (...roles: RoleName[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
