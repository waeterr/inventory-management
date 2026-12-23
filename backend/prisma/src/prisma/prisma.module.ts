import { Module, Global } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/**
 * Global Prisma module. No need to import this in every feature module.
 */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
