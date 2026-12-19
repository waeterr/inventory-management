# Sistem Manajemen Inventaris Perpustakaan

Aplikasi inventaris perpustakaan: React + Vite frontend, NestJS backend, PostgreSQL.

Spesifikasi lengkap ada di [`docs/PRD.md`](docs/PRD.md).

## Struktur

```
backend/    NestJS REST API di /api/v1 (Prisma + PostgreSQL)
frontend/   React + Vite UI
docs/       PRD
```

Masing-masing punya README sendiri: [`backend/README.md`](backend/README.md) dan
[`frontend/README.md`](frontend/README.md).

## Menjalankan (Windows)

Tiga hal harus hidup: PostgreSQL, backend, frontend.

**1. PostgreSQL** — instance portable di `%LOCALAPPDATA%\pgsql`:

```powershell
& "$env:LOCALAPPDATA\pgsql\pgsql\bin\pg_ctl.exe" -D "$env:LOCALAPPDATA\pgsql\data" -l "$env:LOCALAPPDATA\pgsql\pg.log" start
```

Matikan dengan `... pg_ctl.exe -D "$env:LOCALAPPDATA\pgsql\data" stop`.

**2. Backend**

```powershell
cd backend
npm install --legacy-peer-deps
npm run start:dev      # http://localhost:3000/api/v1
```

Migrasi & seed (sekali saja, atau setelah mengubah `contract.prisma`):

```powershell
npm run contract:emit
npm run db:update
npm run db:seed
```

**3. Frontend**

```powershell
cd frontend
npm install
npm run dev            # http://localhost:5173
```

Masuk dengan `admin@library.local` / `Admin123!` — **ganti password ini sebelum
dipakai sungguhan**.

## Sudah selesai

- **Fase 1–2** — fondasi, skema 13 tabel, autentikasi JWT dengan refresh token
  HttpOnly yang dirotasi setiap refresh, RBAC (Administrator / Inventory Staff /
  Viewer).
- **Fase 3** — master data: kondisi, kategori, lokasi berjenjang.
- **Fase 4** — CRUD inventaris: pencarian, filter, urutan, paginasi di sisi
  server; riwayat perubahan per field; arsip/pulihkan (tanpa hapus permanen).
- **Frontend** — login, daftar & detail inventaris, form tambah/ubah, riwayat,
  serta halaman kategori, lokasi, dan kondisi. UI menyesuaikan diri dengan role.

## Belum dikerjakan

- **Fase 5** — dashboard dengan agregat nyata.
- **Impor Excel** — dengan pratinjau dan validasi sebelum masuk (PRD melarang
  impor tanpa pratinjau).
- Unggah gambar barang.
