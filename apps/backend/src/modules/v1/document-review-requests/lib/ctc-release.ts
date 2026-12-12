/**
 * RON-151: Certified True Copy release and paid -> certify handoff helpers.
 *
 * - Release happens when the seal lands (post-seal hook) or in the cron sweep, never on a read.
 * - The certified copy (the sealed PDF) is downloadable by the principal and the originating ENP
 *   once the request is Certified / Released.
 * - A handoff that stopped after Paid / Ready (stage paid_ready, quote still quote_sent) is resumed.
 */

export const CTC_CERTIFIED_COPY_NOT_RELEASED_MESSAGE =
	"The certified copy is available once your notary certifies and releases it."

export const CTC_CERTIFIED_COPY_NOT_FOUND_MESSAGE = "Certified True Copy not found"

/** Leave the live payment path this long before the cron retries a stalled handoff. */
export const CTC_HANDOFF_RETRY_GRACE_MS = 2 * 60_000

export type CtcCertifiedCopyAccess = "ok" | "not_found" | "not_released"

/**
 * Only the principal (client) and the originating ENP may download the certified copy. Anyone
 * else gets not_found so request ids can't be probed.
 */
export function ctcCertifiedCopyAccess(
	row: { ctcStage: string | null; clientUserId: string; enpUserId: string | null },
	viewerUserId: string
): CtcCertifiedCopyAccess {
	if (!row.ctcStage) return "not_found"
	const allowed =
		row.clientUserId === viewerUserId || (row.enpUserId !== null && row.enpUserId === viewerUserId)
	if (!allowed) return "not_found"
	return row.ctcStage === "certified_released" ? "ok" : "not_released"
}

/** Review ids whose active files touch one of the sealed QuickSign projects. */
export function ctcReviewIdsForSealedProjects(
	fileRows: readonly { reviewRequestId: string; quicksignProjectId: string | null }[],
	projectIds: readonly string[]
): Set<string> {
	const sealed = new Set(projectIds)
	const ids = new Set<string>()
	for (const file of fileRows) {
		if (file.quicksignProjectId && sealed.has(file.quicksignProjectId)) ids.add(file.reviewRequestId)
	}
	return ids
}

/** A paid CTC whose quote is still open: payment landed but the certify bootstrap didn't finish. */
export function ctcHandoffIsResumable(row: {
	ctcStage: string | null
	status: string
}): boolean {
	return row.ctcStage === "paid_ready" && row.status === "quote_sent"
}
