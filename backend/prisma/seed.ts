import 'dotenv/config';
import { db } from './src/prisma/db.js';
import { hash } from 'argon2';
import { ROLE_NAMES } from './src/roles/role.enum.js';

/** A role row without relations — what the ORM's default select returns. */
type RoleRow = {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const DEFAULT_CONDITIONS = [
  { name: 'Baik', description: 'Kondisi barang baik dan berfungsi normal' },
  { name: 'Rusak Ringan', description: 'Barang masih dapat digunakan dengan perbaikan ringan' },
  { name: 'Rusak Berat', description: 'Barang memerlukan perbaikan besar' },
  { name: 'Tidak Dapat Digunakan', description: 'Barang tidak dapat digunakan lagi' },
  { name: 'Tidak Diketahui', description: 'Kondisi barang belum diverifikasi' },
];

async function seed(): Promise<void> {
  console.log('🌱 Seeding database...');

  // Seed roles
  console.log('Creating roles...');
  const roles = await Promise.all(
    Object.values(ROLE_NAMES).map(async (name): Promise<RoleRow> => {
      const existing = await db.orm.public.Role.where({ name }).first();
      if (existing) {
        console.log(`  ✓ Role "${name}" already exists`);
        return existing;
      }
      const role = await db.orm.public.Role.create({
        id: crypto.randomUUID(),
        name,
        description: name === ROLE_NAMES.ADMIN
          ? 'Full system access'
          : name === ROLE_NAMES.STAFF
          ? 'Can manage inventory items'
          : 'Read-only access',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      console.log(`  ✓ Created role "${name}"`);
      return role;
    }),
  );

  const adminRole = roles.find((r) => r.name === ROLE_NAMES.ADMIN);
  if (!adminRole) {
    throw new Error('Admin role not found after seeding');
  }

  // Seed admin user
  console.log('Creating admin user...');
  const adminEmail = 'admin@library.local';
  const existingAdmin = await db.orm.public.User.where({ email: adminEmail }).first();

  if (!existingAdmin) {
    const passwordHash = await hash('Admin123!');
    await db.orm.public.User.create({
      id: crypto.randomUUID(),
      name: 'Administrator',
      email: adminEmail,
      passwordHash,
      roleId: adminRole.id,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    console.log(`  ✓ Created admin user (${adminEmail} / Admin123!)`);
  } else {
    console.log(`  ✓ Admin user already exists`);
  }

  // Seed conditions
  console.log('Creating default conditions...');
  for (const condition of DEFAULT_CONDITIONS) {
    const existing = await db.orm.public.Condition.where({ name: condition.name }).first();
    if (!existing) {
      await db.orm.public.Condition.create({
        id: crypto.randomUUID(),
        name: condition.name,
        description: condition.description,
      });
      console.log(`  ✓ Created condition "${condition.name}"`);
    } else {
      console.log(`  ✓ Condition "${condition.name}" already exists`);
    }
  }

  console.log('✅ Seed completed');
}

seed()
  .catch((error) => {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await db.close();
  });
