import { and, desc, eq, isNull, sql } from "drizzle-orm"

import type { createDBClient } from "@repo/db/client"
import { auditEvents, subOrgAdminInvites, subOrgs, users } from "@repo/db/schema"
import { findForeignFirmMembership } from "@repo/db/staff-firm-membership"

type DB = ReturnType<typeof createDBClient>

/**
 * When a firm is created, the admin email is stored as a placeholder invite
 * (no `users` row). Promote on:
 * - `user.create.after` (email sign-up or first-time Google), and
 * - `session.create.after` for `/callback/google` (returning Google accounts
 *   that skip user.create).
 */
export async function claimPendingSubOrgAdminInvite(
	db: DB,
	input: { userId: string; email: string; name?: string | null }
): Promise<boolean> {
	const email = input.email.trim().toLowerCase()
	if (!email || !input.userId) return false

	const [invite] = await db
		.select({
			id: subOrgAdminInvites.id,
			subOrgId: subOrgAdminInvites.subOrgId,
			adminName: subOrgAdminInvites.adminName,
			userId: subOrgAdminInvites.userId,
		})
		.from(subOrgAdminInvites)
		.where(sql`lower(${subOrgAdminInvites.email}) = ${email}`)
		.orderBy(desc(subOrgAdminInvites.createdAt))
		.limit(1)
	if (!invite) return false
	// A different person already accepted this email's invite.
	if (invite.userId && invite.userId !== input.userId) return false

	const [user] = await db
		.select({ platformRole: users.platformRole, deletedAt: users.deletedAt })
		.from(users)
		.where(eq(users.id, input.userId))
		.limit(1)
	if (!user || user.deletedAt) return false
	if (user.platformRole !== "none" && user.platformRole !== "sub_org_admin") return false

	const now = new Date()
	const displayName = input.name?.trim() || invite.adminName?.trim() || email

	return db.transaction(async tx => {
		// L-a: re-check under a lock on the account row; client/ENP joins lock the same row.
		const [locked] = await tx
			.select({ platformRole: users.platformRole, deletedAt: users.deletedAt })
			.from(users)
			.where(eq(users.id, input.userId))
			.for("update")
		if (!locked || locked.deletedAt) return false
		if (locked.platformRole !== "none" && locked.platformRole !== "sub_org_admin") return false
		// T-014 H1 (minimal F4): never promote a client or ENP of a firm outside the tree it would
		// administer (the invited org + any org it owns, their descendants and their ancestors).
		const foreign = await findForeignFirmMembership(tx, {
			userId: input.userId,
			treeRootIds: [invite.subOrgId],
		})
		if (foreign) {
			// Refused claims are audited rather than failing silently.
			await tx.insert(auditEvents).values({
				actorUserId: input.userId,
				subOrgId: invite.subOrgId,
				eventType: "sub_org_admin_invite_claim_refused",
				targetTable: "sub_org_admin_invites",
				targetId: invite.id,
				payload: {
					reason: "foreign_firm_membership",
					membership: foreign.membership,
					foreignSubOrgId: foreign.subOrgId,
				},
				occurredAt: now,
			})
			return false
		}

		// The sign-up insert can still be uncommitted when this hook runs on another
		// connection. Accepting the invite then would strand the account as a client.
		const [updatedUser] = await tx
			.update(users)
			.set({
				platformRole: "sub_org_admin",
				name: displayName,
				emailVerified: true,
				updatedAt: now,
			})
			.where(eq(users.id, input.userId))
			.returning({ id: users.id })
		if (!updatedUser) return false

		await tx
			.update(subOrgs)
			.set({ ownerId: input.userId, updatedAt: now })
			.where(
				and(eq(subOrgs.id, invite.subOrgId), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt))
			)

		await tx
			.update(subOrgAdminInvites)
			.set({
				userId: input.userId,
				acceptedAt: now,
				updatedAt: now,
			})
			.where(eq(subOrgAdminInvites.id, invite.id))

		return true
	})
}
