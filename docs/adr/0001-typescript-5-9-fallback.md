# ADR 0001 — Use TypeScript 5.9 fallback for Phase 0 baseline

**Status:** Accepted
**Date:** 2026-09-08

## Context
Execution Protocol v1.0 preferred TypeScript 6 but explicitly defined stable TypeScript 5.9 as the only fallback if Phase 0 compatibility failed.

A fresh registry probe from the actual checkout environment returned npm E404 for `typescript@6.0.0`. An un-installable package cannot pass the required install/build compatibility gate.

## Decision
Pin `typescript@5.9.3` for the initial repository baseline.

No other TypeScript major/minor fallback is authorized by this ADR.

## Consequences
- Next.js 16.3.4 / React 19.2 / Astryx 0.5.2 compatibility will be validated against TypeScript 5.9.3 when the lockfile/install gate is executable.
- TypeScript 6 must not be adopted automatically when/if registry availability changes.
- A future move to TypeScript 6 is a dependency-maintenance task under the Execution Protocol, with fresh compatibility/build/typecheck evidence.
