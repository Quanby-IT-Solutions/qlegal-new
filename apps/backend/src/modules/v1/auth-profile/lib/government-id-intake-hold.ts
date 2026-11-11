import { and, eq, inArray, isNotNull } from "drizzle-orm"

import { DOCUMENT_REVIEW_QUOTE_SEND_WINDOW_MS, QUOTE_PAYMENT_WINDOW_MINUTES } from "@repo/contracts"
import { appointments, clientProfiles, documentReviewRequests, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { assertGovernmentIdAllowsNotarialActs } from "./assert-government-id-allows-notarial-acts"
import { resumeDeadlineAfterHold } from "./government-id-intake-hold-deadline"

const PAYMENT_WINDOW_MS = QUOTE_PAYMENT_WINDOW_MINUTES * 60 * 1000

/**
 * While a client's government ID blocks new intake, open quote timers must not run out
 * into a cancellation. When the block clears, add the held duration back. If that
 * moment is already past, restart the original window from now instead of cancelling.
 */
export async function governmentIdIntakeBlocksUser(userId: string): Promise<boolean> {
	const result = await assertGovernmentIdAllowsNotarialActs(userId)
	return !result.ok
}

export async function rememberGovernmentIdIntakeHold(
	userId: string,
	now = new Date()
): Promise<void> {
	const [client] = await db
		.select({ blockedAt: clientProfiles.governmentIdIntakeBlockedAt })
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)
	if (client && !client.blockedAt) {
		await db
			.update(clientProfiles)
			.set({ governmentIdIntakeBlockedAt: now, updatedAt: now })
			.where(eq(clientProfiles.userId, userId))
	}
	const [enp] = await db
		.select({ blockedAt: enpProfiles.governmentIdIntakeBlockedAt })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)
	if (enp && !enp.blockedAt) {
		await db
			.update(enpProfiles)
			.set({ governmentIdIntakeBlockedAt: now, updatedAt: now })
			.where(eq(enpProfiles.userId, userId))
	}
}

/** Resume a paused deadline. Restarts the window when the extended instant is already past. */
export async function extendOpenQuotes(userId: string, heldAt: Date, now: Date): Promise<void> {
	const heldMs = Math.max(0, now.getTime() - heldAt.getTime())
	const openAppointments = await db
		.select({ id: appointments.id, quoteExpiresAt: appointments.quoteExpiresAt })
		.from(appointments)
		.where(and(eq(appointments.clientUserId, userId), eq(appointments.status, "quote_sent")))
	for (const row of openAppointments) {
		const next = resumeDeadlineAfterHold(row.quoteExpiresAt, heldMs, now, PAYMENT_WINDOW_MS)
		if (!next || !row.quoteExpiresAt) continue
		await db
			.update(appointments)
			.set({ quoteExpiresAt: next, updatedAt: now })
			.where(eq(appointments.id, row.id))
	}

	const reviews = await db
		.select({
			id: documentReviewRequests.id,
			status: documentReviewRequests.status,
			quoteExpiresAt: documentReviewRequests.quoteExpiresAt,
			offersOpenUntil: documentReviewRequests.offersOpenUntil,
		})
		.from(documentReviewRequests)
		.where(
			and(
				eq(documentReviewRequests.clientUserId, userId),
				inArray(documentReviewRequests.status, ["open", "pending", "quote_sent"])
			)
		)
	for (const row of reviews) {
		const quoteExpiresAt =
			row.status === "quote_sent"
				? resumeDeadlineAfterHold(row.quoteExpiresAt, heldMs, now, PAYMENT_WINDOW_MS)
				: row.quoteExpiresAt
		const offersOpenUntil = resumeDeadlineAfterHold(
			row.offersOpenUntil,
			heldMs,
			now,
			DOCUMENT_REVIEW_QUOTE_SEND_WINDOW_MS
		)
		if (quoteExpiresAt === row.quoteExpiresAt && offersOpenUntil === row.offersOpenUntil) continue
		await db
			.update(documentReviewRequests)
			.set({
				...(quoteExpiresAt && row.quoteExpiresAt ? { quoteExpiresAt } : {}),
				...(offersOpenUntil && row.offersOpenUntil ? { offersOpenUntil } : {}),
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))
	}
}

async function clearHold(table: "client" | "enp", userId: string, now: Date): Promise<void> {
	if (table === "client") {
		await db
			.update(clientProfiles)
			.set({ governmentIdIntakeBlockedAt: null, updatedAt: now })
			.where(eq(clientProfiles.userId, userId))
		return
	}
	await db
		.update(enpProfiles)
		.set({ governmentIdIntakeBlockedAt: null, updatedAt: now })
		.where(eq(enpProfiles.userId, userId))
}

/** Extend timers for profiles whose government-ID block has cleared, then drop the hold stamp. */
export async function releaseClearedGovernmentIdIntakeHolds(now = new Date()): Promise<number> {
	const [clients, enps] = await Promise.all([
		db
			.select({
				userId: clientProfiles.userId,
				blockedAt: clientProfiles.governmentIdIntakeBlockedAt,
			})
			.from(clientProfiles)
			.where(isNotNull(clientProfiles.governmentIdIntakeBlockedAt)),
		db
			.select({
				userId: enpProfiles.userId,
				blockedAt: enpProfiles.governmentIdIntakeBlockedAt,
			})
			.from(enpProfiles)
			.where(isNotNull(enpProfiles.governmentIdIntakeBlockedAt)),
	])

	let released = 0
	for (const row of clients) {
		if (!row.blockedAt) continue
		if (await governmentIdIntakeBlocksUser(row.userId)) continue
		await extendOpenQuotes(row.userId, row.blockedAt, now)
		await clearHold("client", row.userId, now)
		released += 1
	}
	for (const row of enps) {
		if (!row.blockedAt) continue
		if (await governmentIdIntakeBlocksUser(row.userId)) continue
		await extendOpenQuotes(row.userId, row.blockedAt, now)
		await clearHold("enp", row.userId, now)
		released += 1
	}
	return released
}
