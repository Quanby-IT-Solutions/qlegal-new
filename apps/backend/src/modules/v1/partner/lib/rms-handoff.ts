import { ForbiddenException, GoneException, Logger, NotFoundException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, gt, inArray, isNull, or } from "drizzle-orm"

import {
	documentReviewRequestFiles,
	integrationApiKeys,
	integrationUserLinks,
	partnerDocumentHandoffs,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { hashPartnerSecret } from "@/modules/v1/external-api/lib/integration-api-key"

/**
 * Validation of an RMS handoff token, shared by `PartnerDocumentsService.prepareRmsUpload` and by
 * the document review `create` handler, which skips the upload location gate for an RMS handoff
 * (decided: the RMS handoff is ungated, like the DMS handoff). One implementation, so the bypass
 * can never accept a token that `prepareRmsUpload` would refuse.
 */
export type RmsHandoffRow = typeof partnerDocumentHandoffs.$inferSelect

const log = new Logger("RmsHandoff")

/** Row for a token, but only if this user may see it (RMS rows must be claimed by this user). */
export async function findUserVisibleHandoff(
	userId: string,
	token: string
): Promise<RmsHandoffRow | null> {
	const [row] = await db
		.select()
		.from(partnerDocumentHandoffs)
		.where(eq(partnerDocumentHandoffs.tokenHash, hashPartnerSecret(token)))
		.limit(1)
	if (
		!row ||
		(row.stagedS3Key.includes("/rms/") && !row.claimedByUserId) ||
		(row.claimedByUserId && row.claimedByUserId !== userId)
	) {
		return null
	}
	return row
}

/** Throws if the transfer expired or the user's RMS upload permission is no longer active. */
export async function assertRmsHandoffUsable(userId: string, row: RmsHandoffRow): Promise<void> {
	if (row.expiresAt.getTime() <= Date.now())
		throw new GoneException("Transfer expired. Send the record again from RMS.")
	const [active] = await db
		.select({ id: integrationUserLinks.id })
		.from(integrationUserLinks)
		.innerJoin(integrationApiKeys, eq(integrationApiKeys.id, integrationUserLinks.apiKeyId))
		.where(
			and(
				eq(integrationUserLinks.apiKeyId, row.apiKeyId),
				eq(integrationUserLinks.userId, userId),
				eq(integrationUserLinks.documentUploadAllowed, true),
				isNull(integrationUserLinks.revokedAt),
				isNull(integrationApiKeys.revokedAt),
				or(isNull(integrationApiKeys.expiresAt), gt(integrationApiKeys.expiresAt, new Date()))
			)
		)
		.limit(1)
	if (!active)
		throw new ForbiddenException(
			"RMS upload permission is not active. Manage the existing connection in Qlegal."
		)
}

/** Review request this handoff's file is already attached to, if any. */
export async function findAttachedReviewRequestId(row: RmsHandoffRow): Promise<string | null> {
	const [attached] = row.fileObjectId
		? await db
				.select({ reviewRequestId: documentReviewRequestFiles.reviewRequestId })
				.from(documentReviewRequestFiles)
				.where(eq(documentReviewRequestFiles.fileObjectId, row.fileObjectId))
				.limit(1)
		: []
	return attached?.reviewRequestId ?? row.reviewRequestId ?? null
}

/** The handoff a validated RMS token resolved to. Server-made; the `create` claim needs the id. */
export interface RmsHandoffBypass {
	handoffId: string
}

/**
 * Whether `create` may skip the upload location gate for this RMS handoff token, and which
 * handoff it is. Never throws: any failure (unknown, expired, other user's, revoked, already used,
 * wrong or extra file) is just `null`, and the request is gated as normal.
 *
 * The caller passes the authenticated user id from the server session, never from input. The
 * token is single use: once a review request is created from the handoff's file, the handoff row
 * (and the file attachment) point at it and this returns `null` from then on. This read is not
 * atomic by itself: `create` must claim the handoff with {@link claimRmsHandoffForReview} inside its
 * transaction, which is what actually stops two concurrent creates.
 */
export async function resolveRmsHandoffUploadBypass(params: {
	userId: string
	token: string | undefined
	/** `fileObjectId`s in the create input. They must be exactly the handoff's own file. */
	fileObjectIds: readonly string[]
}): Promise<RmsHandoffBypass | null> {
	const { userId, token, fileObjectIds } = params
	if (!token) return null
	try {
		const row = await findUserVisibleHandoff(userId, token)
		if (!row) return null
		if (!row.stagedS3Key.includes("/rms/") || row.claimedByUserId !== userId) return null
		// The input must be exactly the handoff's one file. Repeats of that same id add no file, so
		// they count once; any other id means an extra file and the upload stays gated.
		const distinctIds = new Set(fileObjectIds)
		if (!row.fileObjectId || distinctIds.size !== 1 || !distinctIds.has(row.fileObjectId))
			return null
		if (await findAttachedReviewRequestId(row)) return null
		await assertRmsHandoffUsable(userId, row)
		return { handoffId: row.id }
	} catch (error) {
		if (!(error instanceof GoneException || error instanceof ForbiddenException)) {
			log.warn(
				`RMS handoff bypass check failed; the upload stays gated: ${error instanceof Error ? error.message : String(error)}`
			)
		}
		return null
	}
}

export const RMS_HANDOFF_ALREADY_USED_CODE = "RMS_HANDOFF_ALREADY_USED"

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

/**
 * Atomically bind the handoff to the review being created, inside the create transaction:
 * `UPDATE ... SET review_request_id = <new> WHERE id = <h> AND review_request_id IS NULL`, and it
 * must change exactly one row. Postgres row-locks the handoff on the UPDATE, so of two concurrent
 * creates the second waits for the first to commit, re-checks `review_request_id IS NULL`, matches
 * nothing and gets here with zero rows. Throwing aborts the whole transaction, so the loser leaves
 * no review, no file rows and no binding behind.
 */
export async function claimRmsHandoffForReview(
	tx: Pick<DbTransaction, "update">,
	params: {
		handoffId: string
		userId: string
		reviewRequestId: string
		fileObjectIds: readonly string[]
		now: Date
	}
): Promise<void> {
	const claimed = await tx
		.update(partnerDocumentHandoffs)
		.set({ reviewRequestId: params.reviewRequestId, updatedAt: params.now })
		.where(
			and(
				eq(partnerDocumentHandoffs.id, params.handoffId),
				eq(partnerDocumentHandoffs.claimedByUserId, params.userId),
				inArray(partnerDocumentHandoffs.fileObjectId, [...params.fileObjectIds]),
				isNull(partnerDocumentHandoffs.reviewRequestId)
			)
		)
		.returning({ id: partnerDocumentHandoffs.id })
	if (claimed.length !== 1) {
		throw new ORPCError("CONFLICT", {
			message: "This RMS document was already submitted.",
			data: { code: RMS_HANDOFF_ALREADY_USED_CODE },
		})
	}
}

export function notFoundHandoff(): NotFoundException {
	return new NotFoundException("Document not found")
}
