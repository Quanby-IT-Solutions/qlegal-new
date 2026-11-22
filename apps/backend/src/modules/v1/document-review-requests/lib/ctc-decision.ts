import { and, eq } from "drizzle-orm"

import {
	CTC_DENIAL_REASON_LABELS,
	type CtcDecision,
	type CtcDenialReason,
	CtcDenialReasonEnum,
} from "@repo/contracts"
import { documentReviewRequestFiles, type documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { activeReviewFileSql } from "./active-review-file"

/** RON-125: the notarial request type that pauses for an ENP decision after payment. */
export const CTC_NOTARIZATION_TYPE = "copy_certification"

type NotarizationTyped = { notarizationType?: string | null }

/**
 * Any Certified True Copy document gates the whole review: after payment it waits in
 * `awaiting_enp_approval` until the ENP approves or denies.
 */
export function reviewRequiresCtcDecision(
	row: NotarizationTyped,
	files: readonly NotarizationTyped[]
): boolean {
	if (row.notarizationType === CTC_NOTARIZATION_TYPE) return true
	return files.some(file => file.notarizationType === CTC_NOTARIZATION_TYPE)
}

/** DB lookup variant for callers that hold only the review row (payment hooks). */
export async function reviewRowRequiresCtcDecision(
	row: Pick<typeof documentReviewRequests.$inferSelect, "id" | "notarizationType">
): Promise<boolean> {
	if (row.notarizationType === CTC_NOTARIZATION_TYPE) return true
	const files = await db
		.select({ notarizationType: documentReviewRequestFiles.notarizationType })
		.from(documentReviewRequestFiles)
		.where(and(eq(documentReviewRequestFiles.reviewRequestId, row.id), activeReviewFileSql()))
	return reviewRequiresCtcDecision(row, files)
}

/** True once the ENP approved: the paid-quote paths may continue into signing. */
export function ctcApprovalGranted(
	row: Pick<typeof documentReviewRequests.$inferSelect, "ctcDecision">
): boolean {
	return row.ctcDecision === "approved"
}

function parseReasons(raw: unknown): CtcDenialReason[] {
	if (!Array.isArray(raw)) return []
	return raw.filter((value): value is CtcDenialReason => CtcDenialReasonEnum.safeParse(value).success)
}

export function shapeCtcDecision(
	row: Pick<
		typeof documentReviewRequests.$inferSelect,
		| "ctcDecision"
		| "ctcDecidedAt"
		| "ctcDenialReasons"
		| "ctcDenialOtherReason"
		| "ctcDenialExplanation"
	>
): CtcDecision | null {
	if (!row.ctcDecision || !row.ctcDecidedAt) return null
	return {
		decision: row.ctcDecision,
		decidedAt: row.ctcDecidedAt.toISOString(),
		reasons: parseReasons(row.ctcDenialReasons),
		otherReason: row.ctcDenialOtherReason ?? null,
		explanation: row.ctcDenialExplanation ?? null,
	}
}

/** Human-readable reason lines for the Notice of Denial ("Other" carries the typed text). */
export function ctcDenialReasonLines(
	reasons: readonly CtcDenialReason[],
	otherReason?: string | null
): string[] {
	return reasons.map(reason =>
		reason === "other"
			? `Other: ${otherReason?.trim() || "Not specified"}`
			: CTC_DENIAL_REASON_LABELS[reason]
	)
}
