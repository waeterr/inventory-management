import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { LocationsService } from './locations.service.js';

interface LocationRow {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  items: number;
}

function createPrisma(rows: LocationRow[]) {
  const collection = {
    include: () => collection,
    orderBy: () => collection,
    where: (filter: { id?: string; parentId?: string }) => {
      const match = rows.find((r) =>
        filter.id !== undefined ? r.id === filter.id : r.parentId === filter.parentId,
      );
      return { first: async () => match ?? null };
    },
    select: () => ({
      where: (filter: { id: string }) => ({
        first: async () => rows.find((r) => r.id === filter.id) ?? null,
      }),
    }),
    all: async () => rows,
    aggregate: async () => ({
      total: rows.filter((r) => r.parentId === 'parent-check').length,
    }),
  };

  return {
    client: { orm: { public: { Location: collection } } },
  };
}

const ROWS: LocationRow[] = [
  { id: 'bld', name: 'Gedung', description: null, parentId: null, items: 0 },
  { id: 'f1', name: 'Lantai 1', description: null, parentId: 'bld', items: 0 },
  { id: 'f2', name: 'Lantai 2', description: null, parentId: 'bld', items: 0 },
  { id: 'room', name: 'Ruang', description: null, parentId: 'f1', items: 0 },
];

describe('LocationsService', () => {
  let service: LocationsService;

  beforeEach(() => {
    service = new LocationsService(createPrisma(ROWS) as never);
  });

  describe('findTree', () => {
    it('nests children under their parent and returns only roots at the top', async () => {
      const tree = await service.findTree();

      expect(tree).toHaveLength(1);
      expect(tree[0]!.name).toBe('Gedung');
      expect(tree[0]!.children.map((c) => c.name).sort()).toEqual(['Lantai 1', 'Lantai 2']);

      const lantai1 = tree[0]!.children.find((c) => c.id === 'f1')!;
      expect(lantai1.children.map((c) => c.name)).toEqual(['Ruang']);
    });

    it('does not lose a node whose parent is missing', async () => {
      const orphanService = new LocationsService(
        createPrisma([
          { id: 'x', name: 'Orphan', description: null, parentId: 'gone', items: 0 },
        ]) as never,
      );

      const tree = await orphanService.findTree();
      expect(tree.map((n) => n.name)).toEqual(['Orphan']);
    });
  });

  describe('update', () => {
    it('rejects making a location its own parent', async () => {
      await expect(service.update('f1', { parentId: 'f1' })).rejects.toThrow(BadRequestException);
    });

    it('rejects moving a location under its own descendant', async () => {
      await expect(service.update('bld', { parentId: 'room' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects a parent that does not exist', async () => {
      await expect(service.update('f1', { parentId: 'missing' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('remove', () => {
    it('refuses to delete a location that still holds items', async () => {
      const withItems = new LocationsService(
        createPrisma([{ id: 'loc', name: 'Gudang', description: null, parentId: null, items: 3 }]) as never,
      );

      await expect(withItems.remove('loc')).rejects.toThrow(ConflictException);
    });
  });
});
