import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Temporal } from '@js-temporal/polyfill';
import type { AssistUsage } from '@careflow/shared';
import {
  PublicHttpException,
  RetryAfterException,
} from '../../common/filters/http-exception-filter';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma-service';
import { clinicDate } from '../availability/scheduling';
import { AssistConfig } from './assist-config';

export function usageDay(now: Date, timezone: string) {
  const local = clinicDate(now, timezone);
  return {
    today: local.toString(),
    date: new Date(local.toString() + 'T00:00:00Z'),
    reset: new Date(
      local.add({ days: 1 }).toZonedDateTime(timezone).epochMilliseconds,
    ),
  };
}

export async function lockPatient(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM User WHERE id = ${userId} AND role = 'PATIENT' AND isActive = TRUE FOR UPDATE
  `;
  if (!rows.length)
    throw new PublicHttpException(
      'CareAssist is available to active patients.',
      403,
    );
}

type Lease = { id: string; date: Date; reset: Date; deadline: number };

@Injectable()
export class UsageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AssistConfig,
  ) {}

  async info(userId: string): Promise<AssistUsage> {
    const day = usageDay(new Date(), this.config.timezone);
    const used =
      (
        await this.prisma.aiDailyUsage.findUnique({
          where: { userId_usageDate: { userId, usageDate: day.date } },
          select: { messages: true },
        })
      )?.messages ?? 0;
    return {
      limit: this.config.daily,
      used,
      remaining: Math.max(0, this.config.daily - used),
      resetAt: day.reset.toISOString(),
      today: day.today,
      available: this.config.enabled,
      timezone: this.config.timezone,
      emergency: this.config.emergency,
      maxMessageLength: this.config.length,
    };
  }

  async reserve(
    userId: string,
    replay?: { conversationId: string; requestId: string },
  ): Promise<Lease | null> {
    const result = await this.prisma.$transaction(
      async (tx) => {
        await lockPatient(tx, userId);
        if (
          replay &&
          (await tx.aiMessage.findFirst({
            where: { ...replay, role: 'ASSISTANT', conversation: { userId } },
            select: { id: true },
          }))
        )
          return { lease: null };
        const now = Date.now();
        const day = usageDay(new Date(now), this.config.timezone);
        const gate = await tx.aiRequestGate.findUnique({ where: { userId } });
        const attempts = (
          Array.isArray(gate?.attempts) ? gate.attempts : []
        ).filter(
          (time): time is number =>
            typeof time === 'number' && time > now - 60_000,
        );
        if (attempts.length >= this.config.rate)
          return {
            error: new RetryAfterException(
              'Too many CareAssist attempts. Try again in a minute.',
              new Date(attempts[0] + 60_000),
            ),
          };
        attempts.push(now);
        await tx.aiRequestGate.upsert({
          where: { userId },
          create: { userId, attempts },
          update: { attempts },
        });
        if (gate?.leaseUntil && +gate.leaseUntil > now) {
          return {
            error: new RetryAfterException(
              'A CareAssist message is already in progress.',
              gate.leaseUntil,
            ),
          };
        }

        const daily = await tx.aiDailyUsage.findUnique({
          where: { userId_usageDate: { userId, usageDate: day.date } },
        });
        if ((daily?.messages ?? 0) >= this.config.daily)
          return {
            error: new RetryAfterException(
              'You have reached today’s CareAssist message limit.',
              day.reset,
            ),
          };
        await tx.aiGlobalUsage.createMany({
          data: [{ usageDate: day.date }],
          skipDuplicates: true,
        });
        const global = await tx.aiGlobalUsage.updateMany({
          where: { usageDate: day.date, messages: { lt: this.config.global } },
          data: { messages: { increment: 1 } },
        });
        if (!global.count)
          return {
            error: new RetryAfterException(
              'The clinic has reached today’s CareAssist message limit.',
              day.reset,
            ),
          };
        await tx.aiDailyUsage.upsert({
          where: { userId_usageDate: { userId, usageDate: day.date } },
          create: { userId, usageDate: day.date },
          update: {},
        });
        const lease = {
          id: randomUUID(),
          date: day.date,
          reset: day.reset,
          deadline: Date.now() + this.config.timeout,
        };
        await tx.aiRequestGate.update({
          where: { userId },
          data: {
            leaseId: lease.id,
            leaseUntil: new Date(lease.deadline + 5000),
          },
        });
        return { lease };
      },
      { isolationLevel: 'ReadCommitted' },
    );
    if ('error' in result) throw result.error;
    return result.lease;
  }

  async accountProviderCall(userId: string, lease: Lease) {
    await this.prisma.$transaction(
      async (tx) => {
        await lockPatient(tx, userId);
        await tx.aiRequestGate.findFirstOrThrow({
          where: { userId, leaseId: lease.id, leaseUntil: { gt: new Date() } },
          select: { userId: true },
        });
        const daily = await tx.aiDailyUsage.updateMany({
          where: {
            userId,
            usageDate: lease.date,
            providerCalls: { lt: this.config.providerDaily },
          },
          data: { providerCalls: { increment: 1 } },
        });
        const global = await tx.aiGlobalUsage.updateMany({
          where: {
            usageDate: lease.date,
            providerCalls: { lt: this.config.providerGlobal },
          },
          data: { providerCalls: { increment: 1 } },
        });
        if (!daily.count || !global.count)
          throw new RetryAfterException(
            'CareAssist has reached its processing budget for today.',
            lease.reset,
          );
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  async release(userId: string, lease: Lease) {
    await this.prisma.$transaction(
      async (tx) => {
        await lockPatient(tx, userId);
        const active = await tx.aiRequestGate.findFirst({
          where: { userId, leaseId: lease.id },
          select: { userId: true },
        });
        if (!active) return;
        await tx.aiRequestGate.updateMany({
          where: { userId, leaseId: lease.id },
          data: { leaseId: null, leaseUntil: null },
        });
        await tx.aiGlobalUsage.updateMany({
          where: { usageDate: lease.date, messages: { gt: 0 } },
          data: { messages: { decrement: 1 } },
        });
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }
}

export function assistRelativeDate(
  value: string,
  timezone: string,
  now = new Date(),
) {
  const day = clinicDate(now, timezone);
  if (value === 'today') return day.toString();
  if (value === 'tomorrow') return day.add({ days: 1 }).toString();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new PublicHttpException(
      'Choose today, tomorrow, or an explicit date.',
      400,
    );
  try {
    return Temporal.PlainDate.from(value, { overflow: 'reject' }).toString();
  } catch {
    throw new PublicHttpException('Choose a valid clinic date.', 400);
  }
}
