# Swift App — Expo / React Native

This is the mobile app component of [Swift Route](../../README.md), a fictional logistics platform built to practice full-stack TypeScript development in a monorepo and test-driven development following industry standards.

Couriers use this app to view and manage their assigned delivery jobs — checking statuses, advancing jobs through the delivery state machine, and reviewing job details.

## Stack

- **Expo SDK 54** + **React Native 0.81**
- **Expo Router** — file-based routing
- **Tamagui** — UI component primitives
- **Zustand** — client state management
- **Axios** — HTTP client
- **Jest** + **React Native Testing Library** — unit and component tests

## Screens

| File | Screen |
|------|--------|
| `app/index.tsx` | My Jobs — courier's job list with status badges, pull-to-refresh, skeleton loading, and courier switcher |
| `app/delivery-job/[id].tsx` | Job Detail — job info, delivery notes, and action button to advance status with optimistic update and rollback |

## Running the App

From the repo root, ensure PocketBase and the NestJS backend are running first (see the [top-level README](../../README.md)).

```bash
# From apps/swift-app
pnpm start        # Expo dev server (press i / a / w for iOS / Android / web)
pnpm ios          # iOS simulator
pnpm android      # Android emulator
```

## Running Tests

```bash
# One-shot run (from repo root)
pnpm --filter ./apps/swift-app test -- --watchAll=false

# Single test file
pnpm --filter ./apps/swift-app test -- --watchAll=false apps/swift-app/app/delivery-job/__tests__/\[id\].test.tsx
```

Tests cover hooks (`useDeliveryJobs`, `useUpdateDeliveryStatus`), the Zustand store (optimistic update and rollback), and the Job Detail screen component lifecycle.

## Path Aliases

- `@/` — maps to the `apps/swift-app/` root
- `@swift-route/types` and `@swift-route/seed-data` — resolved via Metro config watching the monorepo root
