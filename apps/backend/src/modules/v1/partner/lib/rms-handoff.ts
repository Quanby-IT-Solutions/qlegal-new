import { ForbiddenException, GoneException, Logger, NotFoundException } from "@nestjs/common"
import { and, eq, gt, isNull, or } from "drizzle-orm"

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

/**
 * Whether `create` may skip the upload location gate for this RMS handoff token. Never throws:
 * any failure (unknown, expired, other user's, revoked, already used, wrong file) is just `false`,
 * and the request is gated as normal.
 *
 * The caller passes the authenticated user id from the server session, never from input. The
 * token is single use: once a review request is created from the handoff's file, the handoff row
 * (and the file attachment) point at it and this returns `false` from then on.
 */
export async function resolveRmsHandoffUploadBypass(params: {
	userId: string
	token: string | undefined
	/** `fileObjectId`s in the create input. They must be exactly the handoff's own file. */
	fileObjectIds: readonly string[]
}): Promise<boolean> {
	const { userId, token, fileObjectIds } = params
	if (!token) return false
	try {
		const row = await findUserVisibleHandoff(userId, token)
		if (!row) return false
		if (!row.stagedS3Key.includes("/rms/") || row.claimedByUserId !== userId) return false
		// The input must be exactly the handoff's one file. Repeats of that same id add no file, so
		// they count once; any other id means an extra file and the upload stays gated.
		const distinctIds = new Set(fileObjectIds)
		if (!row.fileObjectId || distinctIds.size !== 1 || !distinctIds.has(row.fileObjectId))
			return false
		if (await findAttachedReviewRequestId(row)) return false
		await assertRmsHandoffUsable(userId, row)
		return true
	} catch (error) {
		if (!(error instanceof GoneException || error instanceof ForbiddenException)) {
			log.warn(
				`RMS handoff bypass check failed; the upload stays gated: ${error instanceof Error ? error.message : String(error)}`
			)
		}
		return false
	}
}

export function notFoundHandoff(): NotFoundException {
	return new NotFoundException("Document not found")
}
