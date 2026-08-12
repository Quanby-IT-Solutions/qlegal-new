# Next Page Compile Optimization Tickets

Source plan: `docs/superpowers/plans/2026-08-12-next-page-compile-optimization.md`

## Epic

`NPC` - Next Page Compile Optimization

Goal: reduce slow Next.js dev page compile times by shrinking always-loaded route graphs and lazily loading heavyweight page-specific modules.

## Baseline Evidence

- Cold `/`: `200` in `21.0s`, compile `19.3s`.
- Cold `/login`: `200` in `19.6s`, compile `17.6s`.
- Cold `/dashboard`: `307` in `20.0s`, compile `18.4s`.
- Cold `/admin`: `307` in `20.4s`, compile `18.8s`.
- Warm `/`: `200` in `165ms`, compile `9ms`.
- Warm-ish `/register`: `200` in `4.0s`, compile `3.9s`.
- Warm-ish `/contract-copilot`: `307` in `3.8s`, compile `3.7s`.
- Warm-ish `/appointments/x/meeting`: `200` in `8.8s`, compile `8.3s`.

## Global Constraints

- Use `pnpm`, never npm or yarn.
- Do not create barrel files in `apps/`.
- Co-locate types with code in `apps/`; do not create `*.types.ts` files.
- Keep `app/` routing-only; feature logic belongs in `features/`, `core/`, or `services/`.
- Use `@/` imports inside `apps/web`.
- Keep behavior equivalent unless a ticket explicitly changes loading timing.
- Every optimization ticket must record before/after page compile timing from the benchmark.
- Do not optimize by removing required user-facing functionality.

## Build Order

1. [NPC-1 Add repeatable Next dev page compile benchmark](./NPC-1-page-compile-benchmark.md)
2. [NPC-2 Lazy load guided tours from authenticated navigation](./NPC-2-lazy-load-guided-tours.md)
3. [NPC-3 Split meeting route into heavy dynamic panels](./NPC-3-meeting-dynamic-panels.md)
4. [NPC-4 Move LiveKit stage behind a smaller client boundary](./NPC-4-livekit-boundary.md)
5. [NPC-5 Reduce root layout compile surface](./NPC-5-root-layout-compile-surface.md)
6. [NPC-6 Lazy load auth development-only UI](./NPC-6-auth-dev-ui-lazy-load.md)
7. [NPC-7 Audit Hugeicons and heavy import strategy](./NPC-7-heavy-import-audit.md)
8. [NPC-8 Final verification and regression check](./NPC-8-final-verification.md)

