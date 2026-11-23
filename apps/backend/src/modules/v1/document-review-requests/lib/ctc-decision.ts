import { and, eq } from "drizzle-orm"

import {
	CTC_DENIAL_REASON_LABELS,
	type CtcDecision,
	type CtcDenialReason,
	CtcDenialReasonEnum,
	type DocumentReviewRequest,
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

/**
 * RON-126: a Certified True Copy must be paid before the ENP decides — online, or cash for
 * in-person / remote notarization. Waived ₱0, billing arrangement and outside ("external")
 * payment cannot be verified on the platform, so they are not allowed.
 */
export const CTC_ALLOWED_PAYMENT_CHANNELS = ["altpaynet", "cash"] as const

export const CTC_PAYMENT_CHANNEL_MESSAGE =
	"Certified True Copy requests must be paid online or in cash before you can approve them. Waived, billing arrangement and outside payments are not available."

export const CTC_ZERO_FEE_MESSAGE =
	"Certified True Copy requests need a fee above ₱0. The client pays before you approve or deny."

export function ctcQuotePaymentError(args: {
	paymentChannel: string | null | undefined
	totalPhp: number
}): string | null {
	const channel = args.paymentChannel ?? "altpaynet"
	if (!(CTC_ALLOWED_PAYMENT_CHANNELS as readonly string[]).includes(channel)) {
		return CTC_PAYMENT_CHANNEL_MESSAGE
	}
	if (args.totalPhp <= 0) return CTC_ZERO_FEE_MESSAGE
	return null
}

/**
 * The act each document will carry once the quote is saved: the quote line item wins over the
 * act the client picked at upload (the ENP may correct it).
 */
export function effectiveQuoteNotarizationTypes(
	lineItems: ReadonlyArray<{ fileObjectId: string; notarizationType?: string | null }>,
	files: ReadonlyArray<{ fileObjectId: string; notarizationType?: string | null }>
): NotarizationTyped[] {
	const byFile = new Map(lineItems.map(item => [item.fileObjectId, item.notarizationType]))
	return files.map(file => ({
		notarizationType: byFile.get(file.fileObjectId) ?? file.notarizationType ?? null,
	}))
}

/**
 * RON-129: the ENP certifies alone, with no session, only when every document is a Certified
 * True Copy. Mixed uploads keep the normal session for their other acts (the CTC document in
 * them still needs no party attestation).
 */
export function isCtcOnlyUpload(files: readonly NotarizationTyped[]): boolean {
	return files.length > 0 && files.every(file => file.notarizationType === CTC_NOTARIZATION_TYPE)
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

export const CTC_NOT_CLAIMABLE_MESSAGE =
	"Certified True Copy requests go only to the notary who notarized the record. They cannot be claimed."

/** RON-124: the CTC request summary on a review; null for every non-CTC review. */
export function shapeCtcRequest(
	row: Pick<
		typeof documentReviewRequests.$inferSelect,
		"ctcStage" | "ctcReferenceNo" | "ctcRegistryActId" | "ctcSupportingFiles"
	>
): DocumentReviewRequest["ctc"] {
	if (!row.ctcStage || !row.ctcReferenceNo) return null
	const files = row.ctcSupportingFiles
	return {
		stage: row.ctcStage,
		referenceNo: row.ctcReferenceNo,
		registryActId: row.ctcRegistryActId ?? null,
		supportingFiles: files
			? {
					validIdFileObjectId: files.validIdFileObjectId,
					actingOnBehalf: files.actingOnBehalf,
					authorityFileObjectId: files.authorityFileObjectId ?? null,
					principalCopyFileObjectId: files.principalCopyFileObjectId ?? null,
				}
			: null,
	}
}
