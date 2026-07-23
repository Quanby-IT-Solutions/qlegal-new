# B04 Secretary Messaging Permissions

## Goal

Restrict secretary direct messaging so secretaries can search, open, and message only clients connected to their assigned ENPs, while messages appear as the secretary account.

## Files To Create Or Modify

- Modify `packages/contracts/src/modules/v1/messages/messages.schema.ts`
- Modify `apps/backend/src/modules/v1/messages/messages.service.ts`
- Modify `apps/backend/src/modules/v1/messages/messages.service.spec.ts`
- Modify `apps/web/features/messages/api/messages.hooks.ts` only if contract typing requires frontend query changes

## Requirements

- Load `nestjs-framework`, `orpc-contracts`, `drizzle-postgres`, `security-hardening`, and `testing-strategies` before implementation.
- Add `"Secretary"` to `DmPeerProfileSchema.role`.
- Secretary DM peer search must return only client users connected to assigned ENPs through at least one of:
  - appointment
  - document review request
  - QuickSign project with appointment/client linkage
  - registry act with client profile linkage where available
  - ENB access request requester user
- Secretary `resolvePeerByEmail` must return `null` for unrelated clients.
- Secretary `openConversation` must reject unrelated clients with a forbidden error.
- Existing ENP/client/admin/system DM behavior must remain unchanged.
- `sendMessage` remains participant-based after a valid conversation exists.
- Peer profile for secretary users must display role `"Secretary"`.
- Client-facing messages must use the secretary user's name as sender name.

## Implementation Notes

- Determine the viewer role from the persisted user row and profile state inside `MessagesService`.
- Add a helper equivalent to:

```ts
private async isSecretaryConnectedToClient(secretaryUserId: string, clientUserId: string): Promise<boolean>
```

- Build the connection check from active `secretaryEnpAssignments` joined to existing request/session tables.
- For search, apply the existing name/email filter after limiting candidates to connected client ids.
- Preserve the content filter flow in `sendMessage`.
- Do not allow secretaries to message ENPs unless a separate requirement is added later.
- Keep system user conversations read-only as they are today.

## Tests Or Verification

Run:

```bash
pnpm --filter @repo/contracts test
pnpm --filter @repo/backend test -- messages
pnpm --filter @repo/backend typecheck
```

Test cases:

- Secretary can find a client with an appointment under an assigned ENP.
- Secretary cannot find a client connected only to an unassigned ENP.
- Secretary cannot open a conversation with an unrelated client by direct user id.
- Client sees the secretary role/name in peer profile data.
- ENP/client/admin existing search behavior is unchanged.

## Done Criteria

- Secretary DM access is limited to connected clients.
- Related peer profile and schema changes are complete.
- Existing messaging behavior remains covered by tests.
- Relevant changes are committed with a focused message such as `feat: implement B04 secretary messaging permissions`.
