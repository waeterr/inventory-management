# Library Inventory Management System

A library inventory application: React + Vite frontend, NestJS backend, PostgreSQL.

## Structure

backend/    NestJS REST API at /api/v1 (Prisma + PostgreSQL)
frontend/   React + Vite UI

Each has its own README: [`backend/README.md`](backend/README.md) and
[`frontend/README.md`](frontend/README.md).

## Running (Windows)

Three things must be running: PostgreSQL, backend, frontend.

### 1. PostgreSQL

```powershell
& "$env:LOCALAPPDATA\pgsql\pgsql\bin\pg_ctl.exe" -D "$env:LOCALAPPDATA\pgsql\data" -l "$env:LOCALAPPDATA\pgsql\pg.log" start
2. Backend
cd backend
npm install --legacy-peer-deps
npx prisma contract emit
npx prisma db update
npm run db:seed
npm run start:dev
API: http://localhost:3000/api/v1
Swagger: http://localhost:3000/api/docs
3. Frontend
cd frontend
npm install
npm run dev
UI: http://localhost:5173
Seed Credentials
- Email: admin@library.local
- Password: Admin123!
Roles
Role	Access
Administrator	Full access, including master data and users
Inventory Staff	Manage inventory and import
Viewer	Read-only
Features
- JWT authentication with refresh tokens (HttpOnly cookie)
- Role-based authorization
- Master data: categories, locations (tree), conditions
- Inventory CRUD with search, filter, sort, pagination
- Archive and restore, per-field change history
- Excel import: sheet selection, preview, validation, duplicate detection, transactional confirm
- Excel export with active filters
- Dashboard with live aggregates
