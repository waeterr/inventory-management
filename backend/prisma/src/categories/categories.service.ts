import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { buildPaginationMeta, type PaginationMeta } from '../common/dto/pagination-query.dto.js';
import type { CreateCategoryDto } from './dto/create-category.dto.js';
import type { UpdateCategoryDto } from './dto/update-category.dto.js';
import type { CategoryQueryDto } from './dto/category-query.dto.js';

export interface CategoryWithCount {
  id: string;
  name: string;
  description: string | null;
  itemCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedCategories {
  items: CategoryWithCount[];
  meta: PaginationMeta;
}

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: CategoryQueryDto): Promise<PaginatedCategories> {
    const search = query.search?.trim();

    const base = this.prisma.client.orm.public.Category;

    const filtered = search
      ? base.where((c) => c.name.ilike(`%${search}%`))
      : base;

    const [rows, total] = await Promise.all([
      filtered
        .include('items', (items) => items.count())
        .orderBy((c) => c.name.asc())
        .limit(query.pageSize)
        .offset(query.skip)
        .all(),
      filtered.aggregate((a) => ({ total: a.count() })),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        itemCount: row.items,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
      meta: buildPaginationMeta(query.page, query.pageSize, total.total),
    };
  }

  async findOne(id: string): Promise<CategoryWithCount> {
    const category = await this.prisma.client.orm.public.Category
      .include('items', (items) => items.count())
      .where({ id })
      .first();

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    return {
      id: category.id,
      name: category.name,
      description: category.description,
      itemCount: category.items,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  }

  async create(dto: CreateCategoryDto): Promise<CategoryWithCount> {
    const name = dto.name.trim();

    const existing = await this.prisma.client.orm.public.Category.where({ name }).first();
    if (existing) {
      throw new ConflictException(`Category "${name}" already exists`);
    }

    const created = await this.prisma.client.orm.public.Category.create({
      id: crypto.randomUUID(),
      name,
      description: dto.description?.trim() ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return { ...created, itemCount: 0 };
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryWithCount> {
    await this.findOne(id);

    const name = dto.name?.trim();
    if (name) {
      const clash = await this.prisma.client.orm.public.Category.where({ name }).first();
      if (clash && clash.id !== id) {
        throw new ConflictException(`Category "${name}" already exists`);
      }
    }

    await this.prisma.client.orm.public.Category.where({ id }).update({
      ...(name !== undefined ? { name } : {}),
      ...(dto.description !== undefined ? { description: dto.description?.trim() ?? null } : {}),
    });

    return this.findOne(id);
  }

  /**
   * Deletes a category only when no inventory item references it. The PRD
   * forbids cascading a category delete into inventory data.
   */
  async remove(id: string): Promise<void> {
    const category = await this.findOne(id);

    if (category.itemCount > 0) {
      throw new ConflictException(
        `Cannot delete category "${category.name}": ${category.itemCount} item(s) still use it`,
      );
    }

    await this.prisma.client.orm.public.Category.where({ id }).delete();
  }
}
