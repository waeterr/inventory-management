import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateConditionDto } from './dto/create-condition.dto.js';
import type { UpdateConditionDto } from './dto/update-condition.dto.js';

export interface ConditionWithCount {
  id: string;
  name: string;
  description: string | null;
  itemCount: number;
}

@Injectable()
export class ConditionsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<ConditionWithCount[]> {
    const conditions = await this.prisma.client.orm.public.Condition
      .include('items', (items) => items.count())
      .orderBy((c) => c.name.asc())
      .all();

    return conditions.map((condition) => ({
      id: condition.id,
      name: condition.name,
      description: condition.description,
      itemCount: condition.items,
    }));
  }

  async findOne(id: string): Promise<ConditionWithCount> {
    const condition = await this.prisma.client.orm.public.Condition
      .include('items', (items) => items.count())
      .where({ id })
      .first();

    if (!condition) {
      throw new NotFoundException('Condition not found');
    }

    return {
      id: condition.id,
      name: condition.name,
      description: condition.description,
      itemCount: condition.items,
    };
  }

  async create(dto: CreateConditionDto): Promise<ConditionWithCount> {
    const created = await this.prisma.client.orm.public.Condition.create({
      id: crypto.randomUUID(),
      name: dto.name,
      description: dto.description ?? null,
    });

    return { ...created, itemCount: 0 };
  }

  async update(id: string, dto: UpdateConditionDto): Promise<ConditionWithCount> {
    await this.findOne(id);

    await this.prisma.client.orm.public.Condition.where({ id }).update({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
    });

    return this.findOne(id);
  }
}
