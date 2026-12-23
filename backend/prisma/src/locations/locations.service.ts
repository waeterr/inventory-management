import { Injectable, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateLocationDto } from './dto/create-location.dto.js';
import type { UpdateLocationDto } from './dto/update-location.dto.js';

export interface LocationNode {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  itemCount: number;
  children: LocationNode[];
}

export interface FlatLocation {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  itemCount: number;
}

@Injectable()
export class LocationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns the full location tree. The number of locations is small and
   * bounded, so the tree is assembled in memory from one flat query.
   */
  async findTree(): Promise<LocationNode[]> {
    const rows = await this.prisma.client.orm.public.Location
      .include('items', (items) => items.count())
      .orderBy((l) => l.name.asc())
      .all();

    const flat: FlatLocation[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      parentId: row.parentId,
      itemCount: row.items,
    }));

    return buildTree(flat);
  }

  async findFlat(): Promise<FlatLocation[]> {
    const rows = await this.prisma.client.orm.public.Location
      .include('items', (items) => items.count())
      .orderBy((l) => l.name.asc())
      .all();

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      parentId: row.parentId,
      itemCount: row.items,
    }));
  }

  async findOne(id: string): Promise<FlatLocation> {
    const location = await this.prisma.client.orm.public.Location
      .include('items', (items) => items.count())
      .where({ id })
      .first();

    if (!location) {
      throw new NotFoundException('Location not found');
    }

    return {
      id: location.id,
      name: location.name,
      description: location.description,
      parentId: location.parentId,
      itemCount: location.items,
    };
  }

  async create(dto: CreateLocationDto): Promise<FlatLocation> {
    const parentId = dto.parentId ?? null;

    if (parentId) {
      const parent = await this.prisma.client.orm.public.Location.where({ id: parentId }).first();
      if (!parent) {
        throw new BadRequestException('Parent location does not exist');
      }
    }

    const created = await this.prisma.client.orm.public.Location.create({
      id: crypto.randomUUID(),
      name: dto.name.trim(),
      parentId,
      description: dto.description?.trim() ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return { ...created, itemCount: 0 };
  }

  async update(id: string, dto: UpdateLocationDto): Promise<FlatLocation> {
    const current = await this.findOne(id);

    if (dto.parentId !== undefined && dto.parentId !== null) {
      if (dto.parentId === id) {
        throw new BadRequestException('A location cannot be its own parent');
      }
      const parent = await this.prisma.client.orm.public.Location
        .where({ id: dto.parentId })
        .first();
      if (!parent) {
        throw new BadRequestException('Parent location does not exist');
      }
      if (await this.wouldCreateCycle(id, dto.parentId)) {
        throw new BadRequestException('Cannot move a location under its own descendant');
      }
    }

    await this.prisma.client.orm.public.Location.where({ id }).update({
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.description !== undefined ? { description: dto.description?.trim() ?? null } : {}),
      ...(dto.parentId !== undefined ? { parentId: dto.parentId } : {}),
    });

    void current;
    return this.findOne(id);
  }

  /**
   * Deletes a location only when it holds no items and has no children.
   * Deleting a parent would orphan a whole subtree of inventory data.
   */
  async remove(id: string): Promise<void> {
    const location = await this.findOne(id);

    if (location.itemCount > 0) {
      throw new ConflictException(
        `Cannot delete location "${location.name}": ${location.itemCount} item(s) still use it`,
      );
    }

    const childCount = await this.prisma.client.orm.public.Location
      .where({ parentId: id })
      .aggregate((a) => ({ total: a.count() }));

    if (childCount.total > 0) {
      throw new ConflictException(
        `Cannot delete location "${location.name}": it still has ${childCount.total} child location(s)`,
      );
    }

    await this.prisma.client.orm.public.Location.where({ id }).delete();
  }

  /** True when `candidateParentId` is `locationId` itself or one of its descendants. */
  private async wouldCreateCycle(locationId: string, candidateParentId: string): Promise<boolean> {
    let cursor: string | null = candidateParentId;

    while (cursor) {
      if (cursor === locationId) {
        return true;
      }
      const parent: { parentId: string | null } | null =
        await this.prisma.client.orm.public.Location
          .select('parentId')
          .where({ id: cursor })
          .first();
      cursor = parent?.parentId ?? null;
    }

    return false;
  }
}

function buildTree(flat: FlatLocation[]): LocationNode[] {
  const nodes = new Map<string, LocationNode>();
  for (const row of flat) {
    nodes.set(row.id, { ...row, children: [] });
  }

  const roots: LocationNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}
