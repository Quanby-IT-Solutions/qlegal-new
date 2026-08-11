# BE-01 Database Screen-Share Acknowledgments

**Status:** Done

**Goal:** Add persistence for per-signer screen-share acknowledgment before signing.

## Scope

Modify `packages/db/src/schema.ts` and generate a Drizzle migration for a new table:

- `meeting_signing_screen_share_acknowledgments`

The table must uniquely identify an acknowledgment by:

- appointment
- signing target kind
- signing target id
- signer user
- signer role

## Files

- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/<generated>_signing_screen_share_acknowledgments.sql`

## Schema

Add near `meetingSignatureRequests` / `meetingEnbSignatureRequests`:

```ts
export const meetingSigningScreenShareAcknowledgments = createTable(
	"meeting_signing_screen_share_acknowledgments",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		targetKind: t.text("target_kind").notNull().$type<"document" | "enb_entry">(),
		targetId: t.text("target_id").notNull(),
		signerUserId: t
			.text("signer_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		signerRole: t
			.text("signer_role")
			.notNull()
			.$type<"notary" | "principal" | "witness" | "enp">(),
		acknowledgedAt: t.timestamp("acknowledged_at").notNull().defaultNow(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("meeting_screen_share_ack_appointment_idx").on(t.appointmentId),
		index("meeting_screen_share_ack_signer_idx").on(t.signerUserId),
		uniqueIndex("meeting_screen_share_ack_target_signer_uidx").on(
			t.appointmentId,
			t.targetKind,
			t.targetId,
			t.signerUserId,
			t.signerRole
		),
	]
)
```

## Acceptance Criteria

- The new table exists in Drizzle schema.
- The table cascades when an appointment is deleted.
- The uniqueness constraint prevents duplicate acknowledgment rows for the same signing turn.
- The migration is generated and committed.

## Verification

```bash
pnpm --filter @repo/db generate
pnpm --filter @repo/db typecheck
```
