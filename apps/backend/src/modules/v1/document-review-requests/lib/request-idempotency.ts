import { and, eq } from "drizzle-orm"

import { documentReviewRequests } from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

/**
 * Replay protection for `documentReviewRequest.create` from the mobile app.
 *
 * The phone sends an `Idempotency-Key` header on every create and reuses it when it resends
 * after a timeout. A create that already landed under that key, for that client, returns the
 * original request instead of inserting a second one. DMS batch creates keep their own
 * `dmsBatchId` replay check; the key is honoured only when no batch id is sent.
 */

/** The partial unique index that makes a concurrent replay fail rather than duplicate. */
export const IDEMPOTENCY_INDEX = "document_review_requests_client_idempotency_key_uidx"

const MAX_KEY_LENGTH = 255

/** The key from a request header, or null when there is none worth honouring. */
export function normalizeIdempotencyKey(raw: unknown): string | null {
	const value = Array.isArray(raw) ? raw[0] : raw
	if (typeof value !== "string") return null
	const key = value.trim()
	return key.length > 0 && key.length <= MAX_KEY_LENGTH ? key : null
}

/** `db` or a transaction: only `select` is used. */
export type ReplayReader = Pick<typeof db, "select">

/** The request this client already created under [key], if any. */
export async function findReplayedRequest(
	reader: ReplayReader,
	clientUserId: string,
	key: string | null
): Promise<typeof documentReviewRequests.$inferSelect | null> {
	if (!key) return null
	const [row] = await reader
		.select()
		.from(documentReviewRequests)
		.where(
			and(
				eq(documentReviewRequests.clientUserId, clientUserId),
				eq(documentReviewRequests.idempotencyKey, key)
			)
		)
		.limit(1)
	return row ?? null
}
