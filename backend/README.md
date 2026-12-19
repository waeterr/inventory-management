# Library Inventory — Backend

NestJS 12 + Prisma 8 (contract-first) + PostgreSQL 16.

## Requirements

- Node.js 22+
- PostgreSQL 15+ (16 direkomendasikan)

## Setup

```bash
npm install --legacy-peer-deps
cp .env.example .env      # lalu isi nilainya
```

`--legacy-peer-deps` diperlukan karena bug resolusi peer di npm 10.

### Environment

| Variable | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | ya | `postgresql://user:pass@localhost:5432/library_inventory` |
| `JWT_ACCESS_SECRET` | ya | min. 32 karakter |
| `JWT_REFRESH_SECRET` | ya | min. 32 karakter |
| `FRONTEND_URL` | ya | origin CORS, boleh dipisah koma |
| `PORT` | tidak | default `3000` |
| `NODE_ENV` | tidak | `production` mengaktifkan cookie `secure` + `sameSite=strict` |

## Prisma 8 — contract-first

Proyek ini memakai **Prisma 8**, yang berbeda dari Prisma 5/6:

- Schema ada di `src/prisma/contract.prisma`, bukan `prisma/schema.prisma`.
- Query lewat `db.orm.public.<Model>`, bukan `prisma.<model>.findMany()`.
- Setelah mengubah schema, **wajib** emit ulang:

```bash
npm run contract:emit     # regenerasi src/prisma/contract.json + contract.d.ts
```

- Perintah CLI terkait database: `prisma db init` (database kosong), `prisma db update` (sinkron schema tanpa migration history), `prisma migration plan` / `db migrate` (production).

### Filter: shorthand vs callback

Filter shorthand (`.where({ status: 'active' })`) **hanya** mendukung kesamaan satu field. Kunci seperti `and`, `or`, `ilike`, `contains` tidak dikenali — Prisma melempar `Model "X" has no field "or"` saat runtime, bukan saat compile. Untuk kondisi gabungan, pakai callback dengan helper dari `@prisma/orm-postgres/orm-client`:

```ts
import { and, or } from '@prisma/orm-postgres/orm-client';

// Cocokkan beberapa kolom sekaligus, case-insensitive
items.where((i) => or(i.name.ilike('%komputer%'), i.itemCode.ilike('%komputer%')));

// Gabungkan filter
items.where((i) => and(i.status.eq('active'), i.quantity.gte(1)));
```

Operator per-field: `eq`, `neq`, `gt`, `lt`, `gte`, `lte`, `like`, `ilike`, `in`, `notIn`, `isNull`, `isNotNull`. Relasi: `categories.some({ ... })`. Helper `fns` yang disebut dokumentasi tidak terisi di build ini — impor `and`/`or`/`not` langsung dari `@prisma/orm-postgres/orm-client`.

## Database

```bash
npm run contract:emit     # 1. emit contract
npm run db:init           # 2. buat tabel (database kosong)
npm run db:seed           # 3. seed roles, admin, kondisi default
```

Seed membuat:

- Role: `Administrator`, `Inventory Staff`, `Viewer`
- Admin: `admin@library.local` / `Admin123!` — **ganti setelah login pertama**
- Kondisi: Baik, Rusak Ringan, Rusak Berat, Tidak Dapat Digunakan, Tidak Diketahui

## Menjalankan

```bash
npm run start:dev         # watch mode
npm run build && node dist/main.js
```

- API: `http://localhost:3000/api/v1`
- Swagger: `http://localhost:3000/api/docs`

## Autentikasi

- Access token (JWT, 15 menit) dikirim sebagai `Authorization: Bearer <token>`.
- Refresh token (7 hari) disimpan di cookie `HttpOnly` pada path `/api/v1/auth` — **tidak pernah** di localStorage.
- Refresh token di database hanya disimpan sebagai hash SHA-256.
- Rotasi: setiap `POST /auth/refresh` mencabut token lama dan menerbitkan yang baru.

### Endpoint

| Method | Path | Akses |
|---|---|---|
| POST | `/auth/login` | publik |
| POST | `/auth/refresh` | publik (butuh cookie) |
| POST | `/auth/logout` | butuh token |
| GET | `/auth/me` | butuh token |
| POST | `/auth/change-password` | butuh token |

### Master data

| Method | Path | Akses |
|---|---|---|
| GET | `/conditions` | semua role |
| GET | `/conditions/:id` | semua role |
| POST | `/conditions` | Administrator |
| PATCH | `/conditions/:id` | Administrator |
| GET | `/categories?page=&pageSize=&search=` | semua role |
| GET | `/categories/:id` | semua role |
| POST | `/categories` | Administrator, Inventory Staff |
| PATCH | `/categories/:id` | Administrator, Inventory Staff |
| DELETE | `/categories/:id` | Administrator — hanya bila tidak dipakai barang |
| GET | `/locations?flat=true` | semua role |
| GET | `/locations/:id` | semua role |
| POST | `/locations` | Administrator, Inventory Staff |
| PATCH | `/locations/:id` | Administrator, Inventory Staff |
| DELETE | `/locations/:id` | Administrator — hanya bila tanpa barang & tanpa child |

Aturan master data:

- **Kategori** tidak boleh dihapus selama masih dipakai barang (409), mencegah data inventaris ikut terhapus.
- **Lokasi** hierarkis: menghapus parent yang masih punya child ditolak (409); memindahkan lokasi ke bawah turunannya sendiri ditolak (400).
- Nama kategori/kondisi unik; duplikat ditolak (409).
- Setiap operasi tulis dicatat ke `audit_logs` (kegagalan audit tidak menggagalkan operasi).

### Inventaris

| Method | Path | Akses |
|---|---|---|
| GET | `/inventory` | semua role |
| GET | `/inventory/:id` | semua role |
| GET | `/inventory/:id/history` | semua role |
| POST | `/inventory` | Administrator, Inventory Staff |
| PATCH | `/inventory/:id` | Administrator, Inventory Staff |
| POST | `/inventory/:id/archive` | Administrator, Inventory Staff |
| POST | `/inventory/:id/restore` | Administrator, Inventory Staff |

Query parameter `GET /inventory` — semua diproses di server:

| Parameter | Keterangan |
|---|---|
| `page`, `pageSize` | paginasi; `pageSize` maks 100 |
| `search` | case-insensitive, mencakup nama, kode barang, NUP, merek/tipe, deskripsi, label |
| `status` | `active` (default) atau `archived` |
| `locationId`, `categoryId`, `conditionId` | filter relasi |
| `minValue`, `maxValue` | batas nilai (inklusif) |
| `acquisitionFrom`, `acquisitionTo` | rentang tanggal perolehan (inklusif) |
| `sortBy` | `name`, `itemCode`, `nup`, `quantity`, `createdAt`, `updatedAt` |
| `sortOrder` | `asc` atau `desc` (default `desc`) |

Nilai yang tidak ada di daftar putih (`sortBy`, `status`) ditolak 400 — nama kolom arbitrer tidak pernah diteruskan ke database.

Aturan inventaris:

- **`name` bukan identitas unik.** Barang boleh bernama sama; identitas adalah `id`.
- **`itemCode` dan `nup` opsional**, karena data sumber sering tidak punya keduanya.
- **`value` dikirim sebagai string** (`"7500000.50"`) agar presisi uang tidak hilang; maksimal 2 desimal, lebih dari itu ditolak 400.
- **Edit mencatat riwayat per-field.** Hanya field yang benar-benar berubah yang masuk `inventory_histories`; PATCH tanpa perubahan tidak menambah entri.
- **Arsip adalah soft delete.** Barang terarsip hilang dari daftar `active` tetapi tetap bisa dibaca lewat detail dan `status=archived`, lalu dipulihkan dengan `restore`.
- **Barang terarsip tidak bisa diedit** (409) — harus di-`restore` dulu. Mengarsipkan/memulihkan dua kali juga 409.
- Referensi `conditionId`/`locationId`/`categoryIds` yang tidak ada ditolak 400 sebelum menyentuh foreign key.

### Format respons

```json
{ "data": { }, "meta": { "page": 1, "pageSize": 20, "total": 42, "totalPages": 3 } }
```

`meta` hanya ada pada endpoint berpaginasi. Error memakai satu amplop:

```json
{ "statusCode": 409, "error": "Conflict", "message": "...", "path": "/api/v1/...", "timestamp": "..." }
```

Detail internal tidak pernah dikirim ke klien — error tak terduga dicatat ke log, klien hanya menerima `500 Internal server error`.

### Otorisasi

`JwtAuthGuard` dan `RolesGuard` terpasang **global**. Artinya setiap endpoint tertutup secara default; endpoint publik harus ditandai `@Public()`, dan endpoint berbatas role memakai `@Roles(...)`.

Role diperiksa ulang dari database setiap request, sehingga penonaktifan akun atau perubahan role berlaku langsung tanpa menunggu access token kedaluwarsa.

## Test

```bash
npm test          # unit test (Vitest)
npm run test:e2e
npm run lint
```

## Struktur

```text
src/
├── main.ts                    # bootstrap, ValidationPipe, CORS, Swagger
├── app.module.ts              # root module + global guards
├── auth/                      # login, refresh, logout, me, change-password
├── audit-logs/                # AuditLogService — dipakai semua modul
├── categories/                # master data kategori
├── conditions/                # master data kondisi
├── locations/                 # master data lokasi (hierarkis)
├── inventory/                 # CRUD inventaris, arsip, riwayat perubahan
├── common/
│   ├── decorators/            # @Public, @Roles, @CurrentUser
│   ├── dto/                   # pagination
│   ├── filters/               # HttpExceptionFilter
│   ├── guards/                # JwtAuthGuard, RolesGuard
│   └── types/                 # amplop respons
├── config/env.validation.ts   # env wajib — app menolak boot bila kurang
├── prisma/
│   ├── contract.prisma        # data contract (Prisma 8)
│   ├── contract.json/.d.ts    # hasil emit — jangan diedit
│   ├── db.ts                  # Prisma client
│   ├── prisma.module.ts
│   └── prisma.service.ts
└── roles/role.enum.ts         # nama role yang di-seed
prisma/
└── seed.ts                    # seed roles, admin, kondisi
```
