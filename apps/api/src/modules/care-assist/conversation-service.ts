import { Injectable } from '@nestjs/common';
import type { AssistBlock, AssistMessage } from '@careflow/shared';
import type { Prisma } from '../../generated/prisma/client';
import { PublicHttpException } from '../../common/filters/http-exception-filter';
import { PrismaService } from '../../prisma/prisma-service';
import { AssistConfig } from './assist-config';
import { conversationTitle, minimize } from './assist-policy';
import { lockPatient } from './usage-service';

const VISIBLE_MESSAGES = 100;
const RETENTION_MS = 30 * 86400000;
const HEADER = { id: true, title: true, updatedAt: true } as const;
const MESSAGE = {
  id: true,
  requestId: true,
  role: true,
  text: true,
  blocks: true,
  createdAt: true,
} as const;

function project(
  row: Prisma.AiMessageGetPayload<{ select: typeof MESSAGE }>,
): AssistMessage {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    blocks: Array.isArray(row.blocks)
      ? (row.blocks as unknown as AssistBlock[])
      : [],
  };
}

@Injectable()
export class ConversationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AssistConfig,
  ) {}

  async list(userId: string) {
    await this.prisma.aiConversation.deleteMany({
      where: { userId, updatedAt: { lt: new Date(Date.now() - RETENTION_MS) } },
    });
    return this.prisma.aiConversation.findMany({
      where: { userId },
      select: HEADER,
      orderBy: { updatedAt: 'desc' },
      take: 20,
    });
  }

  async create(userId: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockPatient(tx, userId);
      await tx.aiConversation.deleteMany({
        where: {
          userId,
          updatedAt: { lt: new Date(Date.now() - RETENTION_MS) },
        },
      });
      if ((await tx.aiConversation.count({ where: { userId } })) >= 20)
        throw new PublicHttpException(
          'Delete an older conversation before starting another.',
          409,
        );
      return tx.aiConversation.create({
        data: { userId, title: 'New conversation' },
        select: HEADER,
      });
    });
  }

  async detail(userId: string, id: string) {
    const { messages, ...header } =
      await this.prisma.aiConversation.findFirstOrThrow({
        where: { id, userId },
        select: {
          ...HEADER,
          messages: {
            select: MESSAGE,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: VISIBLE_MESSAGES,
          },
        },
      });
    return { ...header, messages: messages.reverse().map(project) };
  }

  async remove(userId: string, id: string) {
    await this.prisma.aiConversation.delete({ where: { id, userId } });
  }

  async rename(userId: string, id: string, value: string) {
    const title = value.normalize('NFKC').trim().replace(/\s+/g, ' ');
    if (
      !title ||
      title === 'New conversation' ||
      title.length > 80 ||
      minimize(title) !== title ||
      /[<>@]|\d{4,}/.test(title)
    )
      throw new PublicHttpException(
        'Use a short, distinct title without personal details.',
        400,
      );
    return this.prisma.$transaction(async (tx) => {
      await lockPatient(tx, userId);
      return tx.aiConversation.update({
        where: { id, userId },
        data: { title },
        select: HEADER,
      });
    });
  }

  async existing(userId: string, conversationId: string, requestId: string) {
    await this.prisma.aiConversation.findFirstOrThrow({
      where: { id: conversationId, userId },
      select: { id: true },
    });
    const rows = await this.prisma.aiMessage.findMany({
      where: { conversationId, requestId, conversation: { userId } },
      select: MESSAGE,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(project);
  }

  async context(userId: string, conversationId: string) {
    if (!this.config.history) return [];
    const rows = await this.prisma.aiMessage.findMany({
      where: { conversationId, conversation: { userId } },
      select: MESSAGE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: this.config.history,
    });
    return rows.reverse().map(project);
  }

  async save(
    userId: string,
    conversationId: string,
    leaseId: string,
    usageDate: Date,
    requestId: string,
    prompt: string,
    answer: { text: string; blocks: AssistBlock[] },
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockPatient(tx, userId);
      await tx.aiRequestGate.findFirstOrThrow({
        where: { userId, leaseId, leaseUntil: { gt: new Date() } },
        select: { userId: true },
      });
      await tx.aiRequestGate.update({
        where: { userId },
        data: { leaseId: null, leaseUntil: null },
      });
      const conversation = await tx.aiConversation.findFirstOrThrow({
        where: { id: conversationId, userId },
        select: { title: true },
      });
      const now = new Date();
      await tx.aiConversation.update({
        where: { id: conversationId, userId },
        data: {
          updatedAt: now,
          title:
            /^(?:New conversation|Conversation [·-] \d{4}-\d{2}-\d{2})$/.test(
              conversation.title,
            )
              ? conversationTitle(prompt)
              : undefined,
        },
      });
      const user = await tx.aiMessage.create({
        data: {
          conversationId,
          requestId,
          role: 'USER',
          text: prompt,
          createdAt: now,
        },
        select: MESSAGE,
      });
      const assistant = await tx.aiMessage.create({
        data: {
          conversationId,
          requestId,
          role: 'ASSISTANT',
          text: answer.text,
          blocks: answer.blocks as unknown as Prisma.InputJsonValue,
          createdAt: new Date(+now + 1),
        },
        select: MESSAGE,
      });
      // The patient is charged only when the exchange commits.
      await tx.aiDailyUsage.update({
        where: { userId_usageDate: { userId, usageDate } },
        data: { messages: { increment: 1 } },
      });
      const trim = await tx.aiMessage.findMany({
        where: { conversationId },
        select: { id: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: VISIBLE_MESSAGES,
        take: 100,
      });
      if (trim.length)
        await tx.aiMessage.deleteMany({
          where: { conversationId, id: { in: trim.map(({ id }) => id) } },
        });
      return [project(user), project(assistant)];
    });
  }
}
