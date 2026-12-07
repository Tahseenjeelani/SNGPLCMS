# SNGPL Civil Maintenance Management System

A register system for civil-maintenance work at SNGPL stations: complaints, the
Issue Register, Cash Purchases, Scrap / material returns, and a Stock Register
that is computed from those documents.

- **Frontend** – React 18 (Create React App), React Router 6, Recharts.
- **Backend** – Express 4, Mongoose 7, MongoDB, JWT authentication.

The API is the single source of truth. The browser stores nothing except the
sign-in token, and the Stock Register is calculated in one place only
(`backend/services/stockService.js`).

---

## Project layout

```
backend/            Express API (deploy as its own service)
  app.js            createApp(): middleware, routes, error handling
  server.js         env check, MongoDB connection, listen, graceful shutdown
  config.js         environment-driven settings
  constants.js      trade sections, units, source document types, roles
  models/           Mongoose schemas (User, Complaint, Issue, Purchase, Scrap,
                    StockAdjustment, StockVerification, Counter)
  routes/           auth, complaints, issues, purchases, scraps, stock,
                    stockAdjustments, dashboard
  services/         stockService (pure), stockData, linksService,
                    dashboardService, complaintRefs, bootstrapAdmin
  utils/            validation, atomic counters, source documents, errors
  tests/            node:test unit tests + supertest route tests
  seed.js           create the admin / insert demo records
src/                React application
  services/api.js   fetch wrapper (bearer token, timeout, ApiError)
  context/          AuthContext (session restore, login, logout)
  hooks/            useApiResource
  utils/            date and money formatting, stock key, legacy field readers
  components/       Auth, Layout, Dashboard, Complaints, IssueRegister,
                    CashPurchase, ScrapReturn, StockRegister
.github/workflows/  CI
```

---

## Requirements

- Node.js 18 or newer (CI runs Node 22)
- MongoDB 5 or newer (local, Atlas, or the provider's managed database)

> **Why `overrides` pins TypeScript.** `react-scripts` 5.0.1 accepts TypeScript
> 3.2–4.x, while `fork-ts-checker-webpack-plugin` asks for any version ≥ 2.7.
> Current npm installs the newest TypeScript for that peer, and `npm ci` then
> rejects the lockfile as out of sync. `package.json` therefore pins
> `typescript` to 4.9.5. The project itself is plain JavaScript.

---

## Local setup

### 1. Backend

```bash
cd backend
npm ci
cp .env.example .env        # then edit .env
```

`.env` must define at least `MONGODB_URI` and `JWT_SECRET`. The server refuses
to start without them.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `PORT` | no | `5000` | HTTP port |
| `MONGODB_URI` | **yes** | – | MongoDB connection string |
| `JWT_SECRET` | **yes** | – | Token signing secret (≥ 32 characters in production) |
| `JWT_EXPIRES_IN` | no | `8h` | Token lifetime |
| `CORS_ORIGIN` | no | `http://localhost:3000` | Comma-separated list of allowed browser origins |
| `ADMIN_EMAIL` | no | – | With `ADMIN_PASSWORD`, creates the first admin on startup |
| `ADMIN_PASSWORD` | no | – | See above. Existing accounts are never modified. |
| `ADMIN_NAME` | no | `Administrator` | Display name for the bootstrap admin |
| `LOGIN_MAX_ATTEMPTS` | no | `5` | Failed sign-ins allowed per window |
| `LOGIN_WINDOW_MS` | no | `900000` | Lockout window in milliseconds |

Create the first administrator (either way works):

```bash
# one-off: create or update the admin named in .env
npm run seed:admin

# or set ADMIN_EMAIL and ADMIN_PASSWORD and let the server create it on boot
npm start
```

Optional demo data – only inserted when **all** registers are empty, so it can
never overwrite real records:

```bash
npm run seed:sample
```

### 2. Frontend

```bash
npm ci
npm start          # http://localhost:3000
```

In development the React dev server proxies `/api` to `http://localhost:5000`
(the `proxy` field in `package.json`), so no API URL is needed.

For a production build:

```bash
npm run build      # static files in build/
```

`REACT_APP_API_URL` overrides the API base path (default `/api`). Set it to the
full backend URL when the API is served from another origin, for example
`REACT_APP_API_URL=https://api.example.com/api`, and add the frontend's origin
to `CORS_ORIGIN`. The trailing `/api` is optional: `https://api.example.com`
and `https://api.example.com/api` both resolve to the same base.

---

## Scripts

| Location | Command | What it does |
| --- | --- | --- |
| `backend/` | `npm start` | Run the API |
| `backend/` | `npm run dev` | Run the API with nodemon |
| `backend/` | `npm test` | 70 tests: validation, counters, stock math, link aggregation, dashboard helpers, and route tests against in-memory models |
| `backend/` | `npm run seed:admin` | Create or update the admin user |
| `backend/` | `npm run seed:sample` | Insert demo records into empty registers |
| root | `npm start` | React dev server |
| root | `npm run build` | Production build (lint warnings are errors in CI) |
| root | `CI=true npm test -- --watchAll=false` | Frontend smoke test |

The backend tests need no database: `backend/tests/helpers/setup.js` swaps the
Mongoose models for an in-memory stand-in.

---

## How the data model works

### Stock Register

Stock is never stored. `GET /api/stock` derives every row from the active
documents:

```
balance = cash purchases received into store
        + manual stock adjustments (MR / D.A.)
        + site returns and scrap returns
        − issues
```

- A row is identified by **trade section + lower-cased item name + unit**
  (`MASONRY|cement|Bags`). "Cement" in Bags is never merged with "Cement" in
  Kg or with the same name in another trade.
- Each purchase line decides for itself whether it enters the store
  (`isStoreStockItem`). The bill-level flag is only a fallback for lines that
  predate the per-line field.
- A site return is recorded in the unit that was issued. A return in another
  unit is rejected; record it as its own entry.
- Issues cannot take a row below zero. The API checks availability on create
  and on update, and the form shows the same balance.
- The Stock Register is read-only through the API (`405` on writes). Manual
  additions go to `/api/stock-adjustments`; physical-count dates go to
  `PUT /api/stock/verifications/:key`.

### Source documents

Every Issue, purchase line and scrap line names a source document:
`COMPLAINT`, `APPROVAL`, `HSE_ANOMALY`, `EMAIL` or `ROUTINE_WORK`. All except
routine work require a reference number, and a complaint reference must exist
and be **Open**. An existing link may be kept after the complaint is completed.

### Numbering

Document numbers are issued by an atomic `findByIdAndUpdate($inc, upsert)` on a
counter document, so concurrent requests cannot receive the same number.
Prefixes: `IR-`, `CP-`, `SR-`, `ADJ-`. Complaint IDs are `NN/MM/YYYY`.

### Deletion

Registers are audit trails, so deletes are soft (`isActive: false`, with
`deletedAt` and `deletedBy`) and are restricted to administrators. Deleted
records can be restored with `POST /api/<register>/:id/restore`. A complaint
that has linked register entries cannot be deleted (`409`).

### Roles

`admin` can delete, restore and create users; `staff` can create and edit
records. The user is re-read from the database on every request, so a
deactivated account loses access immediately.

---

## API overview

All routes are under `/api`. Everything except `POST /api/auth/login` and
`GET /api/health` requires `Authorization: Bearer <token>`.

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/health` | `503` while MongoDB is not connected |
| `POST` | `/auth/login` | Returns `{ token, user }`; throttled after repeated failures |
| `GET` | `/auth/me` | Current user |
| `POST` | `/auth/users` | Admin only |
| `GET` | `/complaints`, `/complaints/open`, `/complaints/:id`, `/complaints/:id/links` | `?status=` must be a single allowed value |
| `POST` `PUT` `DELETE` | `/complaints`, `/complaints/:id` | `POST /complaints/:id/restore` for admins |
| `GET` `POST` `PUT` `DELETE` | `/issues`, `/issues/:id` | Same restore route |
| `GET` `POST` `PUT` `DELETE` | `/purchases`, `/purchases/:id` | Totals are recomputed server-side |
| `GET` `POST` `PUT` `DELETE` | `/scraps`, `/scraps/:id` | All lines are kept; top-level fields mirror line 1 |
| `GET` | `/stock` | Computed rows with a per-row ledger |
| `PUT` | `/stock/verifications/:key` | Last physical-count date |
| `GET` `POST` `DELETE` | `/stock-adjustments`, `/stock-adjustments/:ref` | Manual stock additions |
| `GET` | `/dashboard/stats?tzOffset=<minutes>` | Counts, distributions, 7-day trend |
| `GET` | `/dashboard/recent-activities` | Merged activity feed |

Complaint IDs contain slashes; URL-encode them in paths
(`/complaints/01%2F07%2F2026`).

---

## Deployment

- **Backend** – deploy `backend/` as its own service, for example on Render
  with Root Directory `backend`, build command `npm ci` (or `npm install`) and
  start command `node server.js`. Set the environment variables above in the
  platform. `JWT_SECRET` and `MONGODB_URI` are mandatory, and `CORS_ORIGIN` must
  list the frontend's origin. `backend/zbpack.json` is the equivalent
  configuration for Zeabur and also assumes the service root is `backend`.
- **Frontend** – build with `npm run build` and serve `build/` as a static
  site (Netlify, Vercel, …). Set `REACT_APP_API_URL` to the backend's URL when
  the API is on another origin, and add the frontend's origin to the backend's
  `CORS_ORIGIN`. `public/_redirects` makes Netlify serve `index.html` for
  every path, so refreshing the browser on `/stock` does not return a 404.
  The sign-in page pings `/api/health` as soon as it opens and sign-in keeps
  trying for up to 75 seconds, so a backend that sleeps when idle still lets
  you in on the first attempt.

---

## Upgrading from the earlier version

- The browser-side `localStorage` copy of the data (`snglData`) is gone. Data
  lives in MongoDB only.
- `backend/models/Stock.js` was removed; the Stock Register is computed.
- Existing documents keep working: issues that only stored `quantity` and
  `isSiteReturn`, and purchase or scrap lines without their own source
  document, are read with the same fallbacks the backend uses.
- Every user needs an account. Create the first admin as described above.
