import { Injectable, type OnModuleDestroy, Logger } from '@nestjs/common';
import { db } from './db.js';

/**
 * Exposes the Prisma 8 client to the rest of the application.
 *
 * Prisma 8 is not a Nest provider: it is a plain client created from the
 * emitted contract. This service is the single injection point so modules do
 * not import the client directly and tests can swap it.
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  readonly client = db;

  async onModuleDestroy(): Promise<void> {
    try {
      await this.client.close();
    } catch (error) {
      this.logger.error('Failed to close the database connection pool', error);
    }
  }
}
