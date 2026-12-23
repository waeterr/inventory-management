import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RolesGuard } from './roles.guard.js';
import { Reflector } from '@nestjs/core';
import { ForbiddenException } from '@nestjs/common';
import { ROLE_NAMES } from '../../roles/role.enum.js';
import type { ExecutionContext } from '@nestjs/common';

function createContext(): ExecutionContext {
  const request = { user: { sub: 'user-1', email: 'a@b.c', roleId: 'role-1' } };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  let reflector: Reflector;
  let prisma: {
    client: {
      orm: {
        public: {
          User: { select: () => { where: () => { first: ReturnType<typeof vi.fn> } } };
          Role: { select: () => { where: () => { first: ReturnType<typeof vi.fn> } } };
        };
      };
    };
  };
  let guard: RolesGuard;
  let userFirst: ReturnType<typeof vi.fn>;
  let roleFirst: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    userFirst = vi.fn();
    roleFirst = vi.fn();
    prisma = {
      client: {
        orm: {
          public: {
            User: { select: () => ({ where: () => ({ first: userFirst }) }) },
            Role: { select: () => ({ where: () => ({ first: roleFirst }) }) },
          },
        },
      },
    };
    reflector = new Reflector();
    guard = new RolesGuard(reflector, prisma as never);
  });

  it('allows an endpoint with no @Roles metadata', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    await expect(guard.canActivate(createContext())).resolves.toBe(true);
  });

  it('allows a user whose database role matches', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([ROLE_NAMES.ADMIN]);
    userFirst.mockResolvedValue({ isActive: true, roleId: 'role-1' });
    roleFirst.mockResolvedValue({ name: ROLE_NAMES.ADMIN });

    await expect(guard.canActivate(createContext())).resolves.toBe(true);
  });

  it('rejects a user with a different role', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([ROLE_NAMES.ADMIN]);
    userFirst.mockResolvedValue({ isActive: true, roleId: 'role-2' });
    roleFirst.mockResolvedValue({ name: ROLE_NAMES.VIEWER });

    await expect(guard.canActivate(createContext())).rejects.toThrow(ForbiddenException);
  });

  it('rejects a deactivated account even with a valid token', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([ROLE_NAMES.ADMIN]);
    userFirst.mockResolvedValue({ isActive: false, roleId: 'role-1' });

    await expect(guard.canActivate(createContext())).rejects.toThrow(ForbiddenException);
    expect(roleFirst).not.toHaveBeenCalled();
  });
});
