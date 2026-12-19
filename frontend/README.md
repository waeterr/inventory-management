# Frontend — Inventaris Perpustakaan

React + Vite + TypeScript UI for the Library Inventory Management System.
Talks to the NestJS backend under `/api/v1`.

## Prerequisites

- Node.js 20+
- The backend running (see `../backend/README.md`)
- PostgreSQL running with the schema migrated and seeded

## Setup

```powershell
cd frontend
npm install
```

Create `.env` in this folder:

```
VITE_API_URL=http://localhost:3000/api/v1
```

`VITE_API_URL` is the only variable. It must point at the backend's API root
**including** `/api/v1`. If it is missing the app falls back to
`http://localhost:3000/api/v1`.

## Run

```powershell
npm run dev      # http://localhost:5173
npm run build    # type-check + production bundle into dist/
npm run preview  # serve the built bundle
```

Log in with the seeded administrator: `admin@library.local` / `Admin123!`
(change this password before any real deployment).

## How auth works

- `POST /auth/login` returns a short-lived **access token** and sets a
  **refresh token** as an `HttpOnly` cookie scoped to `/api/v1/auth`.
- The access token is held **in memory only** (`src/lib/api.ts`), never in
  `localStorage` — an XSS cannot read a long-lived credential from storage.
- On a `401`, the API client silently calls `/auth/refresh` once and retries the
  original request. If the refresh also fails, the user is sent back to `/login`.
- On page load, `AuthProvider` tries `/auth/refresh` so a reload keeps the
  session without the user logging in again.

Because the cookie is `HttpOnly` and cross-origin in dev, every request uses
`credentials: 'include'`, and the backend's CORS allows the Vite origin with
credentials. If you change the dev port, set `FRONTEND_URL` in the backend `.env`.

## Structure

```
src/
  lib/
    api.ts          fetch wrapper, { data, meta } envelope, 401 refresh+retry, ApiError
    types.ts        Types mirroring the backend response shapes
    masterData.ts   conditions / categories / locations hooks + mutations
    inventory.ts    inventory list, detail, history, create/update/archive/restore
  features/
    auth/           AuthProvider, LoginPage, RequireAuth / RequireRole guards
    inventory/      list (filters, sort, pagination), create/edit form, detail + history
    masterdata/     categories, locations (tree), conditions
  components/
    ui.tsx          PageHeader, TableState, Pagination, Badge, formatters
    Toast.tsx       non-blocking success / error toasts
  app/AppLayout.tsx sidebar shell, role-aware navigation
  App.tsx           router + QueryClient
  index.css         all styling (design tokens, layout, table, timeline, tree)
```

## Roles in the UI

The UI hides what a role cannot do, and the backend enforces it regardless:

| Screen         | Administrator | Inventory Staff | Viewer |
| -------------- | ------------- | --------------- | ------ |
| Inventory read | ✓             | ✓               | ✓      |
| Inventory write| ✓             | ✓               | —      |
| Categories     | full          | create/edit     | read   |
| Locations      | full          | create/edit     | read   |
| Conditions     | full          | —               | —      |

`RequireRole` guards `/conditions` for administrators; write controls elsewhere
are hidden with `hasRole('Administrator', 'Inventory Staff')`.

## Notes

- Filter/search/sort/pagination are **server-side**: the URL query is built in
  `src/lib/inventory.ts` and the backend does the work, so large datasets stay
  responsive. Search is debounced 350 ms.
- The list keeps the previous page visible while the next loads
  (`placeholderData`), so the table does not collapse to a spinner.
- Money is formatted from the decimal **string** the API returns, without
  float math.
- The create/edit form mirrors the backend validation rules for instant
  feedback, but the server is still the source of truth — its error messages are
  shown verbatim.
