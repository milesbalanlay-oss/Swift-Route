# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Swift Route is a **pnpm monorepo** with three apps:

- `apps/swift-route` — NestJS 11 backend (TypeScript)
- `apps/swift-app` — Expo / React Native mobile app (TypeScript, Expo Router)
- `apps/database` — PocketBase SQLite database (scripts to download, configure, and seed)

The `packages/` directory holds shared packages consumed by both apps:

- `packages/types` — shared TypeScript types and enums (`@swift-route/types`)
- `packages/seed-data` — shared seed data and ID constants (`@swift-route/seed-data`), used by the database seed script and mobile tests

Ignore `apps/swift-app/app-example/` — it is the Expo scaffold template, not live code.

## Package Manager

Always use **pnpm**. The workspace is defined in `pnpm-workspace.yaml` with hoisted node linking.

## Database (`apps/database`)

PocketBase SQLite backend. The binary is downloaded on first run; data persists in `apps/database/pb_data/` (gitignored).

```bash
pnpm start:db                                       # download binary if missing, start PocketBase on :8090
pnpm --filter @swift-route/database run setup      # create collections (idempotent)
pnpm --filter @swift-route/database run seed       # populate fixture records (skips if data exists)
pnpm --filter @swift-route/database run download   # download binary only
```

The binary download (`scripts/download.ts`) detects the current OS/arch at runtime and fetches the correct release from GitHub. Override the version with `POCKETBASE_VERSION` env var (default: `0.25.2`).

**Collections**:

| Collection | Key fields |
|---|---|
| `couriers` | `name` |
| `delivery_jobs` | `pickup_address`, `dropoff_address`, `package_type` (select), `status` (select), `courier` (relation) |
| `delivery_notes` | `note`, `delivery_job` (relation, cascade-delete) |

After starting PocketBase for the first time, open `http://127.0.0.1:8090/_/` to create the admin account before running `setup` and `seed`.

**Environment** (`apps/swift-route/.env`):
```
PB_URL=http://127.0.0.1:8090
PB_ADMIN_EMAIL=admin@swiftroute.local
PB_ADMIN_PASSWORD=changeme123
```

## Backend (`apps/swift-route`)

NestJS monorepo managed via the Nest CLI. Entry point: `apps/swift-route/src/main.ts`, listening on `PORT` env var or `3000`.

```bash
# from repo root
pnpm start:dev        # watch mode (recommended for development)
pnpm build            # compile via webpack to dist/
pnpm lint             # ESLint with auto-fix
pnpm test             # Jest unit tests (*.spec.ts under apps/)
pnpm test:e2e         # E2E tests (apps/swift-route/test/jest-e2e.json)
pnpm format           # Prettier format all apps/**/*.ts
```

Run a single test file:
```bash
pnpm test -- apps/swift-route/src/delivery-jobs/delivery-jobs.controller.spec.ts
```

### Domain model

The core entity is `DeliveryJob` (defined in `packages/types`):

```
DeliveryJob { id, pickupAddress, dropoffAddress, packageType, status, notes[], courier, createdAt, updatedAt }
Courier     { id, name }
DeliveryNote{ id, note, deliveryId, createdAt }
```

`DeliveryStatus` enforces a one-way state machine: `ASSIGNED → IN_TRANSIT → DELIVERED`. Any invalid transition throws `422 UnprocessableEntityException`.

### NestJS architecture

Module tree: `AppModule` → `DatabaseModule` (global) + `DeliveryJobsModule` → `DeliveryJobsController` → `DeliveryJobsService`.

**`DatabaseModule`** (`src/database/`) is a `@Global()` module that provides a singleton `PB_CLIENT` token. The `PocketbaseProvider` factory authenticates against PocketBase on startup using env vars. Inject it with `@Inject(PB_CLIENT) private readonly pb: PocketBase`.

**DTOs follow a two-type pattern** — an `*Input` type (snake_case, matches API body) and a `*Model` class (implements `DeliveryJob`, transforms input to camelCase domain shape). The model constructor handles all transformation, e.g. converting `courier: string` → `Courier` object.

**Record mapper** (`src/delivery-jobs/mappers/record.mapper.ts`): `mapRecord(pbRecord)` converts a PocketBase record (with `expand.courier` and `expand.delivery_notes_via_delivery_job`) to the `DeliveryJob` domain type. All service methods call this before returning.

**Courier upsert**: `DeliveryJobsService` looks up couriers by name (`getFirstListItem`) before creating a job. If the courier doesn't exist it creates one; if found it reuses the existing record.

### REST endpoints

All routes under `/delivery-jobs`:

| Method | Path | Description |
|--------|------|-------------|
| GET | `/delivery-jobs?courierId=&status=` | Find jobs by courier (required) and optional status |
| GET | `/delivery-jobs/all?courierId=&status=` | Same but validates `courierId` as UUID via `ParseUUIDPipe` |
| GET | `/delivery-jobs/:id` | Get single job |
| POST | `/delivery-jobs` | Create job (status defaults to `ASSIGNED`) |
| PUT | `/delivery-jobs/:id` | Full replace (deletes + recreates notes) |
| PATCH | `/delivery-jobs/:id` | Partial update |
| PATCH | `/delivery-jobs/:id/status` | Advance status (enforces state machine) |
| DELETE | `/delivery-jobs/:id` | Delete job and cascade-delete notes (204) |

### Testing

Unit tests use a `NestJS TestingModule` with `DeliveryJobsService` and a **mock `PB_CLIENT`** provider — not a real PocketBase connection. Each `beforeEach` rebuilds a fresh in-memory store so tests are fully isolated.

Inject the mock like this:
```typescript
{ provide: PB_CLIENT, useValue: createMockPb(store) }
```

The `createMockPb` helper (see the spec file) implements the collection API (`getFullList`, `getOne`, `getFirstListItem`, `getList`, `create`, `update`, `delete`) against plain in-memory arrays, and simulates 404s by throwing `{ status: 404 }`. The service detects 404s via `(err as any)?.status === 404` — **not** `instanceof ClientResponseError` (the CJS build of pocketbase doesn't export named symbols, only the default `Client`).

The Jest config includes `moduleNameMapper` to redirect `pocketbase` imports to the CJS build so they load in the Node/Jest environment:
```json
"moduleNameMapper": { "^pocketbase$": "<rootDir>/node_modules/pocketbase/dist/pocketbase.cjs.js" }
```

### Seed data

`@swift-route/seed-data` exports `COURIER_IDS`, `JOB_IDS`, `courierStore`, `deliveryNotesStore`, `deliveryJobsStore`. At runtime the backend no longer imports from this package — it's used only by `apps/database/scripts/seed.ts` (to populate PocketBase) and by mobile tests (as fixture data).

Three couriers are seeded: `jungkook`, `sophia`, `chris`. Each has three jobs covering all three statuses. `JOB_IDS.ian` is a non-existent ID used to test 404 cases.

**Note**: The legacy UUIDs in `JOB_IDS` / `COURIER_IDS` are not the same as the IDs PocketBase generates. Mobile tests reference these constants as fixture data shapes, not as live PocketBase IDs.

## Mobile App (`apps/swift-app`)

Expo SDK 54 + React Native 0.81 using **Expo Router** (file-based routing).

```bash
cd apps/swift-app
pnpm start            # Expo dev server (press i/a/w for iOS/Android/web)
pnpm ios              # iOS simulator
pnpm android          # Android emulator
pnpm lint             # expo lint (ESLint)
```

Run mobile tests (one-shot, from repo root):
```bash
pnpm --filter ./apps/swift-app test -- --watchAll=false
```

### Routing structure

- `app/_layout.tsx` — root Stack navigator
- `app/index.tsx` — My Jobs list screen
- `app/delivery-job/[id].tsx` — Job Detail screen

### State management

Two Zustand stores:

- `store/delivery-jobs.store.ts` — holds `jobs[]`, `loading`, `error`, `prevJobs` (snapshot for optimistic rollback). `advanceJobStatus` applies optimistic updates; `revertJobStatus` restores `prevJobs` on API failure.
- `store/courier.store.ts` — holds the selected `courierId` (persisted across navigation).

### API client

`services/api-client.ts` — Axios instance. Android emulator routes through `10.0.2.2:3000`; iOS/web uses `localhost:3000`.

### UI library

The app uses **Tamagui** (`2.0.0-rc.41`) for layout primitives (`YStack`, `XStack`, `Button`, `Spinner`, `Separator`) and `Avatar`. Plain React Native `StyleSheet` is used for custom styling where Tamagui is not involved.

### Mobile testing patterns

Tests live in `app/delivery-job/__tests__/` and `hooks/`. Key conventions:

- Tamagui components are shimmed with plain `View`/`React.createElement` in `jest.mock("tamagui", ...)`.
- `UNSAFE_getByProps({ id: "..." })` is used to locate elements because shimmed Tamagui components do not support `testID`.
- Import test fixtures from `@swift-route/seed-data` (`COURIER_IDS`, `JOB_IDS`, `deliveryJobsStore`).

### Path aliases

`@/` maps to `apps/swift-app/` root. `@swift-route/types` and `@swift-route/seed-data` resolve via Metro config watching the monorepo root.

### Theming

Colors and theme tokens live in `constants/theme.ts`. Use `useThemeColor` hook and `ThemedText`/`ThemedView` primitives. `useColorScheme` has a `.web.ts` platform override.

## Shared Types (`packages/types`)

Package name: `@swift-route/types`. No build step — imported directly from source.

- `src/enums.ts` — `DeliveryStatus` and `PackageType` defined as **`const` objects** (not TypeScript `enum`) to work around a NestJS + TypeScript 5.7 incompatibility. Values: `DeliveryStatus.ASSIGNED`, `IN_TRANSIT`, `DELIVERED`; `PackageType.DOCUMENT`, `PERISHABLE`, `FRAGILE`, `APPLIANCE`, `FURNITURE`.
- `src/index.ts` — public surface; re-exports everything

When adding new shared types, define in `src/` and re-export from `src/index.ts`.

## Shared Seed Data (`packages/seed-data`)

Package name: `@swift-route/seed-data`. No build step — imported directly from source.

Exports `COURIER_IDS`, `JOB_IDS`, `courierStore`, `deliveryNotesStore`, `deliveryJobsStore`. The database seed script and mobile tests import from here to ensure consistent fixtures.
