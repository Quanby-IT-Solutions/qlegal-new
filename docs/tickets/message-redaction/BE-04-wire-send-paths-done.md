# BE-04 — Wire filter into both send paths

**Layer:** Backend / NestJS + Contracts
**Package:** `apps/backend`, `packages/contracts`
**Depends on:** BE-02 (data), BE-03 (service)
**Blocks:** FE-02, FE-03 (need the error shape)
**Skills:** `nestjs-framework`, `orpc-contracts`, `error-handling-logging`

## Goal

Run every outgoing message through `ContentFilterService` before storage. Mask profanity, block competitor terms with a typed error. Applies to BOTH surfaces.

## Path 1 — DM `sendMessage`

File: `apps/backend/src/modules/v1/messages/messages.service.ts:426` (`sendMessage`).

Before the `db.insert(dmMessages)` call (line ~448):

```ts
const verdict = this.contentFilter.scan(data.content)
if (verdict.blocked.length > 0) {
	throw new ORPCError("MESSAGE_BLOCKED", {
		message: "Your message contains terms that are not allowed.",
		data: { blocked: verdict.blocked.map(b => b.term) },
	})
}
const safeContent = verdict.maskedText
// ...insert with content: safeContent, and build preview from safeContent
```

- Inject `ContentFilterService` (import `ContentFilterModule` into `MessagesModule`).
- Use `safeContent` for BOTH the inserted `content` AND the `lastMessagePreview` (don't leak unmasked text into the preview).
- The realtime broadcast (`dm:message`) must carry the masked content too.

## Path 2 — session `sendSessionChat`

File: `apps/backend/src/modules/v1/sessions/sessions.service.ts:355` (`sendSessionChat`).

Apply the identical scan/block/mask before persisting + broadcasting. Import `ContentFilterModule` into `SessionsModule`.

## Contract / error shape

- Define the blocked-message error consistently. Prefer an `ORPCError` with a stable code (e.g. `"MESSAGE_BLOCKED"`) and `data.blocked: string[]` so the frontend (FE-02/03) can show which terms were rejected (or a generic message if you'd rather not echo competitor names back).
- Check how existing handlers throw typed errors in this repo (`ORPCError` usage) and match that convention. Document the final code + payload in this ticket's PR description for the FE tickets.

## Optional: public read endpoint for client preview

FE-01 needs the active term list (normalized + action + category) for instant preview. Either:
- (a) add a lightweight read procedure here (`v1.message.getFilterTerms` or a shared `contentFilter.publicList`) returning `{ normalized, action, category }[]` — no raw slur display needed, normalized forms suffice for matching; OR
- (b) let FE-01 reuse the admin list from BE-05 behind the admin guard (only if the composer is admin-only — it is NOT, so prefer (a)).

Pick (a). Cache it (same in-memory list). Do not require auth beyond a normal session.

## Acceptance criteria

- [ ] DM send: competitor term → request fails with `MESSAGE_BLOCKED`, nothing inserted.
- [ ] DM send: profanity → inserted `content` and `lastMessagePreview` are masked; WS broadcast masked.
- [ ] Session chat send: same two behaviors.
- [ ] Clean message: unchanged behavior.
- [ ] Public term-list endpoint returns active terms for FE preview (option a).
- [ ] `pnpm typecheck` + existing message/session specs still pass; add a spec asserting block + mask on each path.

## Notes

- Server is the authority — even if FE-01 misses something, the server masks/blocks.
- Keep the masked-preview rule in mind: preview is built from `data.content.slice(0,100)` today — switch to `safeContent`.
