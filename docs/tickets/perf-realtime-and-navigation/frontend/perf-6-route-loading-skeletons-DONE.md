# PERF-6 Frontend: Route Loading Skeletons

**Agent lane:** B (`agent-lanes.md`) — after PERF-5. Creates `loading.tsx` only; do not edit layouts.

## Goal

When a click is in flight, show the next-route skeleton immediately. Today only `find-notary`, `book-appointments`, and lobby have `loading.tsx`, so the current page freezes until the layout waterfall returns.

## Files

- Create **only** (do not edit existing `layout.tsx` / `page.tsx` — PERF-5 owns those):
  - `apps/web/app/(site)/loading.tsx`
  - `apps/web/app/(admin)/loading.tsx`
  - `apps/web/app/(secretary)/loading.tsx`
  - Optional: `apps/web/app/(warehouse)/loading.tsx`
- Reuse: `apps/web/core/components/ui/skeleton.tsx` and existing page header spacing

## Steps

- [ ] Segment `loading.tsx` files must look like the chrome **inside** the sidebar/header (layout chrome stays; only `children` suspend). Do not remount the whole sidebar.
- [ ] Site skeleton: page title block + 2–3 cards/rows, `aria-busy`, visually quiet (no Motion).
- [ ] Admin/secretary: match their content padding (`p-6` / existing main classes).
- [ ] Do **not** put `loading.tsx` only on individual pages unless a specific route is extra slow after PERF-5; the segment-level file covers all sibling routes.
- [ ] Keep existing route-level loadings (find-notary, book-appointments) if they are more specific.

## Verification

```bash
pnpm --filter @repo/web typecheck
```

Manual: throttle CPU or Network. Click Appointments from Dashboard. Skeleton must appear without waiting for bootstrap.

## Dependencies

None. Can land in parallel with PERF-5.

## Commit And Rename

```bash
git add apps/web/app
git commit -m "$(cat <<'EOF'
feat: add route loading skeletons for authenticated shells

EOF
)"
```
