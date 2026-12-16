import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AuthService', () => {
  const prisma = {
    user: {
      findMany: jest.fn(),
    },
    userRole: { findMany: jest.fn() },
    refreshToken: { create: jest.fn() },
  } as unknown as PrismaService;

  const jwt = { signAsync: jest.fn() } as unknown as JwtService;
  const config = { get: jest.fn() } as unknown as ConfigService;

  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(prisma, jwt, config);
  });

  it('login rejects invalid passwords without leaking account existence details', async () => {
    (prisma.user.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'u1',
        email: 'student@apex.local',
        passwordHash: await argon2.hash('CorrectPass1!'),
        status: 'active',
      },
    ]);

    await expect(
      service.login({ email: 'student@apex.local', password: 'wrong-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('login rejects unknown users', async () => {
    (prisma.user.findMany as jest.Mock).mockResolvedValue([]);

    await expect(
      service.login({ email: 'missing@apex.local', password: 'anything' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
