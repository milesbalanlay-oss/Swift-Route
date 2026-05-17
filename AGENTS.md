# AGENTS.md

## Purpose

This file provides essential instructions and conventions for AI coding agents working in this repository. It is designed to help agents be immediately productive, follow project-specific patterns, and avoid common pitfalls.

**For detailed backend/mobile structure, see [CLAUDE.md](CLAUDE.md). For quickstart and setup, see [README.md](README.md).**

## Project Overview

Swift Route is a **fictional logistics platform** built to practice monorepo-based full-stack development using a single language (TypeScript/JavaScript) across all layers of the stack, and test-driven development following industry-standard patterns.

- **Monorepo managed by pnpm**: Contains a NestJS backend (`apps/swift-route`), an Expo/React Native mobile app (`apps/swift-app`), a PocketBase database workspace (`apps/database`), and shared packages for types and seed data (`packages/types`, `packages/seed-data`).
- **Backend**: Standard NestJS module/controller/service pattern. Entry: `apps/swift-route/src/main.ts`. Persists data in PocketBase (SQLite); seed data loaded via `apps/database` scripts. Use pnpm scripts for build/test/lint.
- **Mobile App**: Expo Router, file-based routing in `app/`. Uses `@/` alias for local imports and `@swift-route/types` for shared types. UI built with Tamagui.
- **Shared Types & Seed Data**: All runtime enums and types are in `packages/types`. Canonical IDs and test fixtures are in `packages/seed-data`.

## Domain Model & Data

- **Domain entities**: `DeliveryJob`, `Courier`, `DeliveryNote` (see `packages/types/src/index.ts`)
- **Seed data**: Canonical IDs and fixtures in `packages/seed-data/src/`; used by the database seed script and mobile tests
- **Database**: PocketBase SQLite — data persists across restarts. Start with `pnpm start:db`, create collections with `pnpm --filter @swift-route/database setup`, and seed with `pnpm --filter @swift-route/database seed`.

## Key Conventions

- **pnpm** is the only supported package manager. Do not use npm or yarn. Use `pnpm install`, `pnpm start:dev`, etc.
- **NestJS**: Add new features as modules in `apps/swift-route/src/`, import into `AppModule`. All data is read from and written to PocketBase via the singleton `PB_CLIENT`.
- **Expo Router**: Place screens in `app/`, use `_layout.tsx` for navigation structure. Use Tamagui for UI primitives.
- **Shared Types**: Update `packages/types/src/enums.ts` for enums, re-export from `packages/types/src/index.ts`. Use only `const` objects for enums (not TypeScript `enum`).
- **Testing (TDD)**: Write tests before implementation. Use Jest for backend (`pnpm test`), and Expo's test runner for mobile. Backend tests use a mock `PB_CLIENT` backed by an in-memory store; each `beforeEach` rebuilds a fresh store so tests are fully isolated. Use canonical IDs from `seed-data` for test fixtures.

## Troubleshooting & Pitfalls

- Only pnpm is supported — do not use npm or yarn.
- PocketBase must be running before starting the backend in dev mode.
- Android emulator uses `10.0.2.2:3000` for backend API; iOS/web uses `localhost:3000`.
- Tamagui components are shimmed in mobile tests; use `UNSAFE_getByProps` for queries.
- The CJS build of PocketBase doesn't export named symbols — detect 404s via `(err as any)?.status === 404`, not `instanceof ClientResponseError`.

## Build & Test Commands

- Install: `pnpm install`
- Database: `pnpm start:db`
- Backend dev: `pnpm start:dev`
- Backend test: `pnpm test`
- Mobile dev: `pnpm --filter ./apps/swift-app start`
- Mobile test: `pnpm --filter ./apps/swift-app test -- --watchAll=false`
- Lint: `pnpm lint`
- Format: `pnpm format`

## Documentation Roles

- **AGENTS.md**: Quick reference for agent conventions, project boundaries, and troubleshooting.
- **CLAUDE.md**: In-depth backend/mobile architecture, REST API, and test conventions.
- **README.md**: Project goals, monorepo structure, endpoint summary, design decisions, and getting started guide.

## Agent Guidance

- Link to existing documentation where possible, do not duplicate.
- Follow the minimal-by-default principle: only include what is not easily discoverable.
- If a convention is unclear, ask for feedback or clarification.
- For backend/mobile specifics, always check CLAUDE.md first.

_Last updated: 2026-05-18_
