import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { hash, verify } from 'argon2';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import jwt from 'jsonwebtoken';
import type { Models } from '../prisma/contract.d.js';

/** The user row without relations, as a plain select returns it. */
type UserRow = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  roleId: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export interface JwtAccessPayload {
  sub: string;
  email: string;
  roleId: string;
}

export interface JwtRefreshPayload {
  sub: string;
  jti: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async login(email: string, password: string): Promise<{ accessToken: string; refreshToken: string; user: Omit<UserRow, 'passwordHash'> }> {
    const user = await this.prisma.client.orm.public.User.where({ email }).first();
    
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await verify(user.passwordHash, password);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const { passwordHash: _, ...userWithoutPassword } = user;
    const tokens = await this.generateTokens(user);

    return { ...tokens, user: userWithoutPassword };
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const secret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');
    
    let payload: JwtRefreshPayload;
    try {
      payload = jwt.verify(refreshToken, secret) as JwtRefreshPayload;
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const tokenHash = createHash('sha256').update(refreshToken).digest('hex');
    
    const storedToken = await this.prisma.client.orm.public.RefreshToken
      .where({ tokenHash })
      .first();

    if (!storedToken || storedToken.revokedAt || storedToken.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = await this.prisma.client.orm.public.User.where({ id: payload.sub }).first();
    
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found or inactive');
    }

    // Revoke old token
    await this.prisma.client.orm.public.RefreshToken
      .where({ id: storedToken.id })
      .update({ revokedAt: new Date() });

    return this.generateTokens(user);
  }

  async logout(refreshToken: string): Promise<void> {
    const tokenHash = createHash('sha256').update(refreshToken).digest('hex');
    
    await this.prisma.client.orm.public.RefreshToken
      .where({ tokenHash })
      .update({ revokedAt: new Date() });
  }

  async hashPassword(password: string): Promise<string> {
    return hash(password);
  }

  async changePassword(userId: string, oldPassword: string, newPassword: string): Promise<void> {
    const user = await this.prisma.client.orm.public.User.where({ id: userId }).first();
    
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const valid = await verify(user.passwordHash, oldPassword);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const newHash = await hash(newPassword);
    await this.prisma.client.orm.public.User.where({ id: userId }).update({ passwordHash: newHash });
  }

  private async generateTokens(user: UserRow): Promise<{ accessToken: string; refreshToken: string }> {
    const accessPayload: JwtAccessPayload = {
      sub: user.id,
      email: user.email,
      roleId: user.roleId,
    };

    const jti = createHash('sha256').update(`${user.id}-${Date.now()}-${Math.random()}`).digest('hex').slice(0, 16);
    const refreshPayload: JwtRefreshPayload = {
      sub: user.id,
      jti,
    };

    const accessSecret = this.config.getOrThrow<string>('JWT_ACCESS_SECRET');
    const refreshSecret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');

    const accessToken = jwt.sign(accessPayload, accessSecret, { expiresIn: '15m' });
    const refreshToken = jwt.sign(refreshPayload, refreshSecret, { expiresIn: '7d' });

    const tokenHash = createHash('sha256').update(refreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    await this.prisma.client.orm.public.RefreshToken.create({
      id: jti,
      userId: user.id,
      tokenHash,
      expiresAt,
      revokedAt: null,
      createdAt: new Date(),
    });

    return { accessToken, refreshToken };
  }

  async validateAccessToken(token: string): Promise<JwtAccessPayload> {
    const secret = this.config.getOrThrow<string>('JWT_ACCESS_SECRET');
    
    try {
      return jwt.verify(token, secret) as JwtAccessPayload;
    } catch {
      throw new UnauthorizedException('Invalid access token');
    }
  }
}
