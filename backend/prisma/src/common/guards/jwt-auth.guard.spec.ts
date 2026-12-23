import { describe, it, expect, vi, beforeEach } from 'vitest';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { Reflector } from '@nestjs/core';
import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';

function createContext(authorization?: string): ExecutionContext {
  const request = { headers: authorization ? { authorization } : {} };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  let authService: { validateAccessToken: ReturnType<typeof vi.fn> };
  let reflector: Reflector;
  let guard: JwtAuthGuard;

  beforeEach(() => {
    authService = {
      validateAccessToken: vi.fn().mockResolvedValue({
        sub: 'user-1',
        email: 'a@b.c',
        roleId: 'role-1',
      }),
    };
    reflector = new Reflector();
    guard = new JwtAuthGuard(authService as never, reflector);
  });

  it('rejects a request with no Authorization header', async () => {
    await expect(guard.canActivate(createContext())).rejects.toThrow(UnauthorizedException);
    expect(authService.validateAccessToken).not.toHaveBeenCalled();
  });

  it('rejects a non-Bearer scheme', async () => {
    await expect(guard.canActivate(createContext('Basic abc'))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('attaches the token payload to the request on success', async () => {
    const context = createContext('Bearer good-token');
    const request = context.switchToHttp().getRequest<{ user?: unknown }>();

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(authService.validateAccessToken).toHaveBeenCalledWith('good-token');
    expect(request.user).toEqual({ sub: 'user-1', email: 'a@b.c', roleId: 'role-1' });
  });

  it('allows endpoints marked @Public without a token', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    await expect(guard.canActivate(createContext())).resolves.toBe(true);
  });
});
