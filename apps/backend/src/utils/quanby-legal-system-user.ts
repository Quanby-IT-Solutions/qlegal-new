import { eq, sql } from "drizzle-orm"

import { users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { QUANBY_LEGAL_SYSTEM_SENDER } from "./quanby-legal-document-password-message"

/** Stable id for the Quanby Legal automated messaging account. */
export const QUANBY_LEGAL_SYSTEM_USER_ID = "quanby-legal-system"

export const QUANBY_LEGAL_SYSTEM_EMAIL = "quanby-legal-system@internal.quanby.local"

export function isQuanbyLegalSystemUserId(userId: string | null | undefined): boolean {
	return userId?.trim() === QUANBY_LEGAL_SYSTEM_USER_ID
}

async function ensureQuanbyLegalSystemUserName(userId: string): Promise<void> {
	await db
		.update(users)
		.set({ name: QUANBY_LEGAL_SYSTEM_SENDER, updatedAt: new Date() })
		.where(eq(users.id, userId))
}

export async function getOrCreateQuanbyLegalSystemUserId(): Promise<string> {
	const [byId] = await db
		.select({ id: users.id, name: users.name })
		.from(users)
		.where(eq(users.id, QUANBY_LEGAL_SYSTEM_USER_ID))
		.limit(1)
	if (byId?.id) {
		if (byId.name !== QUANBY_LEGAL_SYSTEM_SENDER) {
			await ensureQuanbyLegalSystemUserName(byId.id)
		}
		return byId.id
	}

	const [byEmail] = await db
		.select({ id: users.id, name: users.name })
		.from(users)
		.where(sql`lower(${users.email}) = ${QUANBY_LEGAL_SYSTEM_EMAIL}`)
		.limit(1)
	if (byEmail?.id) {
		if (byEmail.name !== QUANBY_LEGAL_SYSTEM_SENDER) {
			await ensureQuanbyLegalSystemUserName(byEmail.id)
		}
		return byEmail.id
	}

	const now = new Date()
	const [inserted] = await db
		.insert(users)
		.values({
			id: QUANBY_LEGAL_SYSTEM_USER_ID,
			name: QUANBY_LEGAL_SYSTEM_SENDER,
			email: QUANBY_LEGAL_SYSTEM_EMAIL,
			emailVerified: true,
			platformRole: "none",
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoNothing({ target: users.id })
		.returning({ id: users.id })

	return inserted?.id ?? QUANBY_LEGAL_SYSTEM_USER_ID
}
