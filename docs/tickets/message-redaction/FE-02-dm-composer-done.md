# FE-02 — Integrate preview into DM composer

**Layer:** Frontend / Next.js
**Package:** `apps/web`
**Depends on:** FE-01, BE-04
**Skills:** `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc`

## Goal

In the DM messages page composer, give live feedback: warn + disable send when a competitor/block term is present; show a masked-preview hint for profanity. Handle the server `MESSAGE_BLOCKED` error gracefully.

## Context (files)

- State + send live in context: `apps/web/features/messages/context/messages-context.tsx`
  - `draft` state: line ~68
  - `sendMessage` callback: lines ~167-178 (calls `send.mutate({ conversationId, content, type })`)
- Composer UI: `apps/web/features/messages/components/messages-chat-area.tsx:249-273` (form + `Input` + send `Button`). Pulls `draft`/`setDraft`/`sendMessage`/`isSending` from `useMessagesContext()`.
- Send hook: `apps/web/features/messages/api/messages.hooks.ts:57-74` (`useSendMessageMutation`).

## Implementation

1. In the context (or a small `use-draft-filter` hook), run `scan(draft, terms)` from FE-01 on `draft` change (memoized).
2. Expose `blockedTerms: string[]` and `hasBlock: boolean` from context.
3. In `sendMessage`: if `hasBlock`, **do not** call `send.mutate`; surface the warning instead.
4. In `messages-chat-area.tsx`:
   - disable the send `Button` when `hasBlock` (alongside existing `!draft.trim() || isSending` conditions).
   - show an inline warning under the input when `hasBlock` (e.g. red helper text: "This message can't be sent.").
   - optional: subtle hint when profanity will be masked ("Some words will be hidden.").
5. Handle the mutation error: if server returns `MESSAGE_BLOCKED` (client missed it), toast the error and keep the draft.

## Acceptance criteria

- [ ] Typing `tiwala`/`unawa` disables send + shows inline warning; no network call fires.
- [ ] Typing profanity keeps send enabled; optional mask hint shown; message sends and renders masked (server-masked).
- [ ] Server `MESSAGE_BLOCKED` error → toast, draft preserved (not cleared).
- [ ] Clean message: unchanged behavior.
- [ ] `pnpm typecheck` + lint pass. Use `size-*` for square icons per project rule.

## Notes

- Keep client check best-effort: if `terms` not loaded yet, allow send (server enforces).
- Don't echo competitor names in user-facing copy if product prefers generic wording — confirm copy with the warning string.
