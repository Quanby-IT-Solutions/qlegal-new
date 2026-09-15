# PERF-10 Backend: Cheap Meeting Signer Reads

**Agent lane:** C (`agent-lanes.md`) — first in the live lane, then PERF-11.

## Goal

`listMeetingDocumentSigners` is polled (and WS-invalidated) during live sessions. It still does sequential auth loads, `ensureReviewFileQuicksignLink`, and DocOnChain sync (8s throttle). The meeting UI should read **DB signer rows** in milliseconds; provider sync belongs on an explicit action or a background job.

## Files

- Modify: `apps/backend/src/modules/v1/sessions/meeting-signers.service.ts` (`listMeetingDocumentSigners` and helpers)
- Modify: `apps/backend/src/modules/v1/sessions/meeting-signers.service.spec.ts` or adjacent spec
- Modify: `apps/backend/src/services/doconchain/doconchain-adapter.service.ts` only if a sync method needs a non-GET entry
- Contracts: change only if you add `syncFromDoconchain?: boolean` (default false) — prefer **no** query flag; keep GET pure

## Steps

- [ ] GET list: appointment access check + signature rows + emails/names. Parallelize `loadEmails` / `loadDisplayNames`.
- [ ] Do **not** `await ensureReviewFileQuicksignLink` on GET.
- [ ] Do **not** start DocOnChain `runSync` on GET (today fire-and-forget still consumes pool/HTTP and races polls). Trigger sync from: signer mutation success, plot/sign complete, or a dedicated mutation the client calls once when opening the panel / on WS “please refresh providers.”
- [ ] Keep `notarizedPdfReady` as DB flags (`notarizedFileObjectId`, project status). Do not vault-list on GET (comments already warn this is expensive).
- [ ] `awaitDoconchainSync` if it exists for tests/admin: opt-in only, never the default poll path.
- [ ] Tests: GET does not call DocOnChain adapter; returns DB signed/waiting/current.

## Verification

```bash
pnpm --filter @repo/backend test -- meeting-signers
pnpm --filter @repo/backend typecheck
```

## Out of scope

- Frontend poll interval (PERF-9).
- TLPE (PERF-11).

## Commit And Rename

```bash
git add apps/backend/src/modules/v1/sessions
git commit -m "$(cat <<'EOF'
fix: keep meeting signer list off doconchain polls

EOF
)"
```
