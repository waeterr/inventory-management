import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

/** A JSON value as Prisma 8's Json column accepts it. */
type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface AuditEntry {
  userId: string;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: JsonValue;
}

/**
 * Writes audit log rows. Audit logging must never break the operation it
 * describes, so failures are logged and swallowed rather than rethrown.
 *
 * Never pass passwords, tokens or other secrets in `metadata`.
 */
@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.client.orm.public.AuditLog.create({
        id: crypto.randomUUID(),
        userId: entry.userId,
        action: entry.action,
        entityType: entry.entityType ?? null,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata ?? null,
        createdAt: new Date(),
      });
    } catch (error) {
      this.logger.error(`Failed to write audit log for action "${entry.action}"`, error);
    }
  }
}
