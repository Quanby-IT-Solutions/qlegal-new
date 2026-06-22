# FE-03 — Integrate preview into session chat panel

**Layer:** Frontend / Next.js
**Package:** `apps/web`
**Depends on:** FE-01, BE-04
**Skills:** `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc`

## Goal

Same live preview (block competitor / mask profanity) inside the in-session chat tab.

## Context (files)

- Panel: `apps/web/features/appointments/components/meeting/session-chat-panel.tsx` (106 lines)
  - local `draft` state: line ~32
  - `submit()` calls the mutation: lines ~39-44
  - input/send `<form>`: lines ~78-102
- Send hook: `apps/web/features/appointments/api/meeting.hooks.ts:55-68` (`useSendSessionChatMutation` → `session.sendSessionChat`).
- Tab wiring (for reference): `apps/web/features/appointments/components/appointment-meeting-content.tsx:844-855` (`TabsContent value="chat"`).

## Implementation

- Reuse FE-01's `scan()` + `use-filter-terms` directly (no duplication).
- Compute `{ hasBlock, blockedTerms }` from `draft` (memoized).
- In `submit()`: bail if `hasBlock`; show inline warning.
- Disable send button when `hasBlock`.
- Handle server `MESSAGE_BLOCKED` error → toast, keep draft.

## Acceptance criteria

- [ ] `tiwala`/`unawa` in session chat → send disabled + warning, no network call.
- [ ] Profanity → sends, renders masked (server-masked).
- [ ] Server block error handled with toast + draft preserved.
- [ ] `pnpm typecheck` + lint pass; `size-*` for square icons.

## Notes

- This panel holds local `draft` state (unlike the DM context). Wire the check locally in the component.
- Keep warning copy consistent with FE-02.
