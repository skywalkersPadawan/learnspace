import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { generateRawToken, hashToken } from '../common/crypto.util';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AuthenticatedUser, AuthTokens, JwtPayload } from './auth.types';

const ROLE_PRIORITY = ['super_admin', 'org_admin', 'instructor', 'student'];

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<{ user: AuthenticatedUser; tokens: AuthTokens }> {
    const organizationId = dto.organizationId ?? null;
    const existing = await this.prisma.user.findFirst({
      where: { email: dto.email, organizationId },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    if (organizationId) {
      const org = await this.prisma.organization.findUnique({ where: { id: organizationId } });
      if (!org) {
        throw new BadRequestException('Organization not found');
      }
    }

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        organizationId,
      },
    });

    const studentRole = await this.prisma.role.findFirst({
      where: { key: 'student', organizationId: null },
    });
    if (organizationId && studentRole) {
      await this.prisma.userRole.create({
        data: {
          userId: user.id,
          roleId: studentRole.id,
          organizationId,
        },
      });
    }

    const verifyRaw = generateRawToken();
    await this.prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(verifyRaw),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      },
    });
    this.logger.log(
      `Email verification link (dev): ${this.config.get('WEB_URL')}/verify-email?token=${verifyRaw}`,
    );

    const profile = await this.buildAuthenticatedUser(user.id);
    const tokens = await this.issueTokens(profile);
    return { user: profile, tokens };
  }

  async login(dto: LoginDto): Promise<{ user: AuthenticatedUser; tokens: AuthTokens }> {
    const user = await this.findUserByEmail(dto.email);
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await argon2.verify(user.passwordHash, dto.password);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.status !== 'active') {
      throw new UnauthorizedException('Account is not active');
    }

    const profile = await this.buildAuthenticatedUser(user.id);
    const tokens = await this.issueTokens(profile);
    return { user: profile, tokens };
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    const tokenHash = hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const profile = await this.buildAuthenticatedUser(stored.userId);
    const tokens = await this.issueTokens(profile);

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return tokens;
  }

  async forgotPassword(email: string): Promise<{ message: string }> {
    const users = await this.prisma.user.findMany({ where: { email } });
    const message = 'If an account exists for that email, a reset link has been sent.';
    if (users.length === 0) {
      return { message };
    }

    for (const user of users) {
      const raw = generateRawToken();
      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(raw),
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
        },
      });
      this.logger.log(
        `Password reset link (dev) for ${user.email}: ${this.config.get('WEB_URL')}/reset-password?token=${raw}`,
      );
    }
    return { message };
  }

  async resetPassword(token: string, password: string): Promise<{ message: string }> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const passwordHash = await argon2.hash(password);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { message: 'Password updated successfully' };
  }

  async verifyEmail(token: string): Promise<{ message: string }> {
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!record || record.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      }),
      this.prisma.emailVerificationToken.delete({ where: { id: record.id } }),
    ]);

    return { message: 'Email verified successfully' };
  }

  async getProfile(userId: string): Promise<AuthenticatedUser> {
    return this.buildAuthenticatedUser(userId);
  }

  private async findUserByEmail(email: string) {
    const matches = await this.prisma.user.findMany({ where: { email } });
    if (matches.length === 1) {
      return matches[0];
    }
    if (matches.length > 1) {
      throw new BadRequestException('Multiple accounts share this email; contact support');
    }
    return null;
  }

  private async buildAuthenticatedUser(userId: string): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const roles = [...new Set(user.userRoles.map((ur) => ur.role.key))];
    const permissions = [
      ...new Set(
        user.userRoles.flatMap((ur) => ur.role.rolePermissions.map((rp) => rp.permission.key)),
      ),
    ];
    const primaryRole = ROLE_PRIORITY.find((r) => roles.includes(r)) ?? roles[0] ?? 'student';

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      organizationId: user.organizationId,
      emailVerified: Boolean(user.emailVerifiedAt),
      roles,
      permissions,
      primaryRole,
    };
  }

  private async issueTokens(user: AuthenticatedUser): Promise<AuthTokens> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      organizationId: user.organizationId,
      roles: user.roles,
      permissions: user.permissions,
    };

    const accessSecret = this.config.getOrThrow<string>('JWT_ACCESS_SECRET');
    const refreshSecret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');
    const accessExpiresIn = this.config.get<string>('JWT_ACCESS_EXPIRES_IN') ?? '15m';
    const refreshExpiresIn = this.config.get<string>('JWT_REFRESH_EXPIRES_IN') ?? '7d';

    const accessToken = await this.jwt.signAsync(payload, {
      secret: accessSecret,
      expiresIn: accessExpiresIn,
    });

    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, type: 'refresh' },
      { secret: refreshSecret, expiresIn: refreshExpiresIn },
    );

    const refreshMs = this.parseDurationMs(refreshExpiresIn);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + refreshMs),
      },
    });

    return { accessToken, refreshToken, expiresIn: accessExpiresIn };
  }

  private parseDurationMs(value: string): number {
    const match = /^(\d+)([smhd])$/.exec(value);
    if (!match) {
      return 7 * 24 * 60 * 60 * 1000;
    }
    const amount = Number(match[1]);
    const unit = match[2];
    const multipliers: Record<string, number> = {
      s: 1000,
      m: 60 * 1000,
      h: 60 * 60 * 1000,
      d: 24 * 60 * 60 * 1000,
    };
    return amount * multipliers[unit];
  }
}
