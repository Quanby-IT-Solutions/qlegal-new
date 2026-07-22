# F05 Secretary Messages

## Goal

Add secretary-safe messaging entry points and secretary console messages page, reusing the existing DM UI while relying on backend permissions to limit conversations to connected clients.

## Files To Create Or Modify

- Create `apps/web/app/(secretary)/secretary/messages/page.tsx`
- Modify `apps/web/features/messages/components/messages-view.tsx`
- Modify `apps/web/features/messages/components/messages-new-chat-dialog.tsx`
- Modify `apps/web/features/messages/components/messages-details-panel.tsx`
- Modify `apps/web/features/messages/api/messages.hooks.ts`
- Create `apps/web/features/secretary/components/secretary-message-client-button.tsx`
- Modify secretary table components from F03/F04 where message buttons are added

## Requirements

- Load `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc`, `security-hardening`, and `testing-strategies` before implementation.
- Add `/secretary/messages` page that renders the existing messages experience inside the secretary shell.
- Secretary new-chat search must use the same message API, relying on B04 backend filtering for connected clients.
- Secretary must not be able to search arbitrary clients from the UI.
- Message-client buttons from secretary tables must open or create a DM only when the row includes a connected client user id.
- Client peer details must display secretary accounts as `Secretary`.
- Existing client, ENP, admin, and system message behavior must remain unchanged.
- The secretary sends messages as their own account, not as the ENP.
- Do not add shared office inbox behavior.

## Implementation Notes

- Reuse `MessagesView` where possible; add props only when needed for route-specific behavior.
- Keep connected-client enforcement on the backend. Frontend filters are convenience only.
- `SecretaryMessageClientButton` should:
  - accept `clientUserId`
  - call the open-conversation mutation
  - navigate to `/secretary/messages?conversationId={id}` or set the selected conversation using the existing messages context pattern
  - show loading and error states
- If existing messages context does not support preselecting via URL, add a small route-query adapter instead of duplicating the chat UI.
- Avoid exposing unrelated user search results in empty/error copy.

## Tests Or Verification

Run:

```bash
pnpm --filter @repo/web test -- messages
pnpm --filter @repo/web test -- secretary
pnpm --filter @repo/web typecheck
pnpm lint
```

Manual verification:

- Secretary can open `/secretary/messages`.
- Secretary can search connected clients.
- Secretary cannot find unrelated clients.
- Message-client button opens a connected client conversation.
- Client sees the secretary name and role in conversation details.
- ENP/client/admin message pages still work.

## Done Criteria

- Secretary messages page works inside the secretary console.
- Secretary message entry points exist on relevant read-only tables.
- Secretary messaging remains limited to connected clients by backend behavior.
- Existing messaging flows are not regressed.
- Relevant changes are committed with a focused message such as `feat: implement F05 secretary messages`.
