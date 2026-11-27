import { ORPCError } from "@orpc/server"
import { and, eq } from "drizzle-orm"

import { documentReviewRequests } from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

import { dmsSubmissionHash } from "./dms-submission-hash"

/**
 * Replay protection for `documentReviewRequest.create` from the mobile app.
 *
 * The phone sends an `Idempotency-Key` header on every create and reuses it when it resends
 * after a timeout. A create that already landed under that key, for that client, returns the
 * original request instead of inserting a second one, **provided the body is the same**: the
 * first create stores a canonical hash of its body, and a resend under the key with another
 * body is refused (409) rather than answered with a request it did not ask for. A key longer
 * than [MAX_KEY_LENGTH] is refused (400) rather than silently dropped. DMS batch creates keep
 * their own `dmsBatchId` replay check; the key is honoured only when no batch id is sent.
 */

/** The partial unique index that makes a concurrent replay fail rather than duplicate. */
export const IDEMPOTENCY_INDEX = "document_review_requests_client_idempotency_key_uidx"

export const MAX_KEY_LENGTH = 255

/**
 * The key from a request header, or null when none was sent.
 *
 * **An over-long key is refused, not ignored.** Ignoring it created the request with no key,
 * so the client's resend made a duplicate while it believed it was protected.
 */
export function normalizeIdempotencyKey(raw: unknown): string | null {
	const value = Array.isArray(raw) ? raw[0] : raw
	if (typeof value !== "string") return null
	const key = value.trim()
	if (key.length === 0) return null
	if (key.length > MAX_KEY_LENGTH) {
		throw new ORPCError("BAD_REQUEST", {
			message: `Idempotency-Key must be at most ${MAX_KEY_LENGTH} characters`,
		})
	}
	return key
}

/** The stable hash of a create body: key order and undefined members do not change it. */
export function idempotentRequestHash(input: unknown): string {
	return dmsSubmissionHash(input)
}

/**
 * Refuses a replay whose body differs from the one the key was first used with (409).
 *
 * A row without a stored hash predates the hash column; it is answered as a replay, as it
 * was before.
 */
export function assertSameReplayedRequest(
	original: { idempotencyRequestHash: string | null },
	requestHash: string | null
): void {
	if (original.idempotencyRequestHash && original.idempotencyRequestHash !== requestHash) {
		throw new ORPCError("CONFLICT", {
			message: "Idempotency-Key was already used for a different request",
		})
	}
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
