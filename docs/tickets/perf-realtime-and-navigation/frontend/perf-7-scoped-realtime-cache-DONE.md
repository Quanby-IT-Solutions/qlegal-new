# PERF-7 Frontend: Scope Realtime Cache Invalidation

**Agent lane:** C (`agent-lanes.md`) — after PERF-10 and PERF-11, then PERF-8, PERF-9.

## Goal

Stop `queryClient.invalidateQueries()` with **no key**. One WS event currently refetches the entire cache (appointments, dashboard, tokens, messages, signers, …), saturates the DB pool, and makes both live updates and the next navigation slow.

## Files (starting set — grep for remaining `invalidateQueries()`)

- Modify: `apps/web/features/appointments/components/appointments-content.tsx`
- Modify: `apps/web/features/appointments/api/appointments.hooks.ts`
- Modify: `apps/web/features/appointments/api/meeting.hooks.ts`
- Modify: `apps/web/features/messages/components/messages-content.tsx`
- Modify: `apps/web/features/messages/context/messages-context.tsx`
- Modify: `apps/web/features/messages/components/dm-peer-chat-sheet.tsx`
- Modify: `apps/web/features/document-review/components/document-reviews-content.tsx`
- Modify: `apps/web/features/document-review/api/document-review.hooks.ts`
- Modify: `apps/web/features/quicksign/api/quicksign.hooks.ts`
- Modify: `apps/web/features/enp-commission-application/api/enp-commission-application.hooks.ts`
- Modify: `apps/web/features/notary-directory/components/book-notarization-booking-quotes.tsx`
- Grep: `invalidateQueries()` in `apps/web` and fix remaining production handlers (ignore test/fixture-only if unused in prod)

## Steps

- [ ] Never call `invalidateQueries()` without `queryKey`.
- [ ] Prefer `setQueryData` when the WS payload already has the new row (session chat, DM message, appointment status).
- [ ] Otherwise invalidate **namespaced** keys only, e.g. `api.appointment.list.key()`, `api.message.getMessages.key()`, `api.session.listMeetingDocumentSigners.key({ input })`.
- [ ] `useIssueJoinTokenMutation` and `useSendSessionChatMutation` must not invalidate the world; chat send should append the returned message or invalidate `listSessionChat` only.
- [ ] Document-review / appointments pending events: invalidate that feature’s list + the specific get query, not dashboard/tokens.
- [ ] Add or extend a small unit/integration test where practical (messages-context or appointments-content is enough) asserting a mocked `invalidateQueries` was called with a key.

## Verification

```bash
rg "invalidateQueries\\(\\)" apps/web --glob '!*.md'
pnpm --filter @repo/web typecheck
```

Manual: two users, one confirms an appointment. Network panel must not explode with every feature’s GETs.

## Out of scope

- Poll interval policy (PERF-9).
- Socket transport (PERF-8).

## Commit And Rename

```bash
git add apps/web/features
git commit -m "$(cat <<'EOF'
fix: scope realtime cache invalidation

EOF
)"
```
