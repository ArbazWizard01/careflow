import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { PublicHttpException } from '../../common/filters/http-exception-filter';
import { PrismaService } from '../../prisma/prisma-service';

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_FORMATS = new Map([
  ['image/jpeg', 'jpeg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

export async function normalizeAvatar(file?: {
  mimetype: string;
  buffer: Buffer;
}) {
  const expected = IMAGE_FORMATS.get(file?.mimetype ?? '');
  if (
    !file ||
    !expected ||
    !file.buffer.length ||
    file.buffer.length > AVATAR_MAX_BYTES
  )
    throw new PublicHttpException(
      'Choose a JPEG, PNG or WebP image up to 5 MB.',
      400,
    );
  try {
    const input = sharp(file.buffer, {
      limitInputPixels: 16_000_000,
      failOn: 'warning',
    });
    const metadata = await input.metadata();
    if (metadata.format !== expected || (metadata.pages ?? 1) !== 1)
      throw new Error();
    return await input
      .rotate()
      .resize(512, 512, { fit: 'cover', withoutEnlargement: true })
      .webp({
        quality: 82,
      })
      .toBuffer();
  } catch {
    throw new PublicHttpException(
      'This file is not a supported, readable photo.',
      400,
    );
  }
}

// Keeping one normalized binary per user makes replacement and removal atomic across API instances.
@Injectable()
export class AvatarStorage {
  constructor(private readonly prisma: PrismaService) {}

  async replace(userId: string, image: Buffer) {
    const id = randomUUID();
    const avatarUrl = '/users/avatars/' + id;
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId, isActive: true },
        data: { avatarUrl },
      });
      await tx.avatarPhoto.upsert({
        where: { userId },
        create: { id, userId, image: Uint8Array.from(image) },
        update: { id, image: Uint8Array.from(image) },
      });
    });
  }

  async remove(userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId, isActive: true },
        data: { avatarUrl: null },
      });
      await tx.avatarPhoto.deleteMany({ where: { userId } });
    });
  }

  async read(id: string) {
    return this.prisma.avatarPhoto.findFirstOrThrow({
      where: {
        id,
        user: { isActive: true, avatarUrl: '/users/avatars/' + id },
      },
      select: { image: true },
    });
  }
}
