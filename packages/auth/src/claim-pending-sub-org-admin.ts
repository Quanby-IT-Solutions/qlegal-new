import { and, eq, isNull, sql } from "drizzle-orm"

import type { createDBClient } from "@repo/db/client"
import { subOrgAdminInvites, subOrgs, users } from "@repo/db/schema"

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
		})
		.from(subOrgAdminInvites)
		.where(
			and(sql`lower(${subOrgAdminInvites.email}) = ${email}`, isNull(subOrgAdminInvites.acceptedAt))
		)
		.limit(1)
	if (!invite) return false

	const now = new Date()
	const displayName = input.name?.trim() || invite.adminName?.trim() || email

	await db.transaction(async tx => {
		await tx
			.update(users)
			.set({
				platformRole: "sub_org_admin",
				name: displayName,
				emailVerified: true,
				updatedAt: now,
			})
			.where(eq(users.id, input.userId))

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
	})

	return true
}
