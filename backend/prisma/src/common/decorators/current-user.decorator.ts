import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { JwtAccessPayload } from '../../auth/auth.service.js';
import type { AuthenticatedRequest } from '../guards/jwt-auth.guard.js';

/**
 * Injects the authenticated user's token payload into a controller method.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): JwtAccessPayload => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    return request.user;
  },
);
