import { Injectable, NotFoundException } from '@nestjs/common';
import { JwtPayload } from '../auth/auth.types';
import { paginationSkipTake } from '../common/dto/pagination.dto';
import { resolveOrganizationId } from '../common/org.util';
import { PrismaService } from '../prisma/prisma.service';
import { QueuesService } from '../queues/queues.service';
import { UpdateNotificationPreferenceDto } from './dto/update-notification-preference.dto';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: QueuesService,
  ) {}

  async list(user: JwtPayload, organizationId?: string, page = 1, pageSize = 30) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { skip, take } = paginationSkipTake(page, pageSize);

    const where = { organizationId: orgId, userId: user.sub };
    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);

    return {
      items,
      unreadCount,
      page,
      pageSize: take,
      total,
      totalPages: Math.max(1, Math.ceil(total / take)),
    };
  }

  async markRead(user: JwtPayload, notificationId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, organizationId: orgId, userId: user.sub },
    });
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(user: JwtPayload, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    await this.prisma.notification.updateMany({
      where: { organizationId: orgId, userId: user.sub, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }

  async listPreferences(user: JwtPayload) {
    return this.prisma.notificationPreference.findMany({
      where: { userId: user.sub },
    });
  }

  async upsertPreference(user: JwtPayload, dto: UpdateNotificationPreferenceDto) {
    return this.prisma.notificationPreference.upsert({
      where: {
        userId_channel_type: {
          userId: user.sub,
          channel: dto.channel,
          type: dto.type,
        },
      },
      create: {
        userId: user.sub,
        channel: dto.channel,
        type: dto.type,
        enabled: dto.enabled,
      },
      update: { enabled: dto.enabled },
    });
  }

  async notifyInApp(params: {
    organizationId: string;
    userId: string;
    type: string;
    title: string;
    body: string;
    link?: string;
    sendEmail?: boolean;
  }) {
    await this.prisma.notification.create({
      data: {
        organizationId: params.organizationId,
        userId: params.userId,
        type: params.type,
        title: params.title,
        body: params.body,
        link: params.link ?? null,
      },
    });

    if (params.sendEmail) {
      const user = await this.prisma.user.findUnique({
        where: { id: params.userId },
        select: { email: true },
      });
      const pref = await this.prisma.notificationPreference.findUnique({
        where: {
          userId_channel_type: {
            userId: params.userId,
            channel: 'email',
            type: params.type,
          },
        },
      });
      const enabled = pref?.enabled ?? true;
      if (user && enabled) {
        await this.queues.enqueueEmail({
          to: user.email,
          subject: params.title,
          text: params.body,
        });
      }
    }
  }
}
