import { and, eq, gt, isNull, sql } from "drizzle-orm"

import type { createDBClient } from "@repo/db/client"
import { secretaryInvites, secretarySubOrgMemberships, users } from "@repo/db/schema"

type DB = ReturnType<typeof createDBClient>

/**
 * Sub-org admins reserve a secretary email as a placeholder invite (no `users` row).
 * Promote on the same hooks as `claimPendingSubOrgAdminInvite`:
 * - `user.create.after` (email sign-up or first-time Google), and
 * - `session.create.after` for returning Google accounts that skip user.create.
 */
export async function claimPendingSecretaryInvite(
	db: DB,
	input: { userId: string; email: string; name?: string | null }
): Promise<boolean> {
	const email = input.email.trim().toLowerCase()
	if (!email || !input.userId) return false

	const now = new Date()
	const [invite] = await db
		.select({
			id: secretaryInvites.id,
			subOrgId: secretaryInvites.subOrgId,
			name: secretaryInvites.name,
			kind: secretaryInvites.kind,
			createdByUserId: secretaryInvites.createdByUserId,
		})
		.from(secretaryInvites)
		.where(
			and(
				sql`lower(${secretaryInvites.email}) = ${email}`,
				isNull(secretaryInvites.acceptedAt),
				isNull(secretaryInvites.revokedAt),
				gt(secretaryInvites.expiresAt, now)
			)
		)
		.limit(1)
	if (!invite) return false

	const [user] = await db
		.select({ platformRole: users.platformRole, deletedAt: users.deletedAt })
		.from(users)
		.where(eq(users.id, input.userId))
		.limit(1)
	// Never repurpose an existing operator/staff account as a secretary.
	if (!user || user.deletedAt || (user.platformRole ?? "none") !== "none") return false

	const displayName = input.name?.trim() || invite.name.trim() || email

	await db.transaction(async tx => {
		await tx
			.update(users)
			.set({
				platformRole: "secretary",
				name: displayName,
				emailVerified: true,
				updatedAt: now,
			})
			.where(eq(users.id, input.userId))

		await tx
			.insert(secretarySubOrgMemberships)
			.values({
				secretaryUserId: input.userId,
				subOrgId: invite.subOrgId,
				kind: invite.kind,
				createdByUserId: invite.createdByUserId,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoNothing()

		await tx
			.update(secretaryInvites)
			.set({ userId: input.userId, acceptedAt: now, updatedAt: now })
			.where(eq(secretaryInvites.id, invite.id))
	})

	return true
}
