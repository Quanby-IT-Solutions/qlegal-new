import { and, eq } from "drizzle-orm"

import {
	CTC_DENIAL_REASON_LABELS,
	CTC_ENF_NAME,
	CtcCommissionVerificationEnum,
	CtcDenialReasonEnum,
	CtcRecordForReleaseEnum,
	CtcRecordVerificationEnum,
	type ApproveCtcReview,
	type CtcDecision,
	type CtcDenialReason,
	type DocumentReviewRequest,
} from "@repo/contracts"
import {
	documentReviewRequestFiles,
	type CtcLetterSnapshot,
	type documentReviewRequests,
	type registryActs,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { activeReviewFileSql } from "./active-review-file"
import type { StoredCtcRequestLetter } from "./ctc-request-letter"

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

function parseReasons(raw: unknown): CtcDenialReason[] {
	if (!Array.isArray(raw)) return []
	return raw.filter(
		(value): value is CtcDenialReason => CtcDenialReasonEnum.safeParse(value).success
	)
}

function parseKeys<T extends string>(raw: unknown, allowed: readonly T[]): T[] {
	if (!Array.isArray(raw)) return []
	return raw.filter((value): value is T => (allowed as readonly unknown[]).includes(value))
}

/** RON-154: the denial reasons as one line, for places that show only a summary. */
export function ctcDenialReasonSummary(
	row: Pick<typeof documentReviewRequests.$inferSelect, "ctcDenialReasons" | "ctcDenialOtherReason">
): string | null {
	const labels = parseReasons(row.ctcDenialReasons).map(reason =>
		reason === "other"
			? `Other: ${row.ctcDenialOtherReason?.trim() || "Not specified"}`
			: CTC_DENIAL_REASON_LABELS[reason]
	)
	return labels.length > 0 ? labels.join("; ") : null
}

export function shapeCtcDecision(
	row: Pick<
		typeof documentReviewRequests.$inferSelect,
		| "ctcDecision"
		| "ctcDecidedAt"
		| "ctcDenialReasons"
		| "ctcDenialOtherReason"
		| "ctcDenialExplanation"
		| "ctcDenialRequirements"
		| "ctcApprovalDetails"
		| "ctcLetter"
	>
): CtcDecision | null {
	if (!row.ctcDecision || !row.ctcDecidedAt) return null
	const details = row.ctcApprovalDetails
	return {
		decision: row.ctcDecision,
		decidedAt: row.ctcDecidedAt.toISOString(),
		reasons: parseReasons(row.ctcDenialReasons),
		otherReason: row.ctcDenialOtherReason ?? null,
		explanation: row.ctcDenialExplanation ?? null,
		additionalRequirements: Array.isArray(row.ctcDenialRequirements)
			? row.ctcDenialRequirements
			: [],
		approval: details
			? {
					commissionVerification: parseKeys(
						details.commissionVerification,
						CtcCommissionVerificationEnum.options
					),
					commissionValidFrom: details.commissionValidFrom ?? null,
					commissionValidTo: details.commissionValidTo ?? null,
					recordVerification: parseKeys(
						details.recordVerification,
						CtcRecordVerificationEnum.options
					),
					recordsApproved: parseKeys(details.recordsApproved, CtcRecordForReleaseEnum.options),
					recordsApprovedOther: details.recordsApprovedOther ?? null,
					additionalAttachments: details.additionalAttachments ?? [],
				}
			: null,
		letterAvailable: Boolean(row.ctcLetter),
	}
}

/** RON-125: the originating ENP decides while the request is Received or Under Review. */
export const CTC_DECISION_OPEN_STAGES = ["received", "under_review"] as const

export function isCtcDecisionOpen(
	row: Pick<typeof documentReviewRequests.$inferSelect, "ctcStage" | "ctcDecision">
): boolean {
	return (
		!row.ctcDecision &&
		(CTC_DECISION_OPEN_STAGES as readonly (string | null)[]).includes(row.ctcStage)
	)
}

/** Approval inputs as stored (deduped, Other text only when Other is ticked). */
export function normalizeCtcApproval(
	input: ApproveCtcReview
): NonNullable<(typeof documentReviewRequests.$inferSelect)["ctcApprovalDetails"]> {
	const recordsApproved = [...new Set(input.recordsApproved)]
	return {
		commissionVerification: [...new Set(input.commissionVerification)],
		commissionValidFrom: input.commissionValidFrom?.trim() || null,
		commissionValidTo: input.commissionValidTo?.trim() || null,
		recordVerification: [...new Set(input.recordVerification)],
		recordsApproved,
		recordsApprovedOther: recordsApproved.includes("other")
			? input.recordsApprovedOther?.trim() || null
			: null,
		additionalAttachments: (input.additionalAttachments ?? []).map(a => a.trim()).filter(Boolean),
	}
}

const LETTER_DATE = new Intl.DateTimeFormat("en-US", {
	timeZone: "Asia/Manila",
	month: "long",
	day: "numeric",
	year: "numeric",
})

/**
 * Letter fields from their sources, in the order the ticket gives: the ENB record first, then the
 * principal's Copy Request letter, then the profiles. The ENP signs; the facility is the ENF line.
 */
export function ctcLetterContext(args: {
	issuedAt: Date
	referenceNo: string
	requestLetter: StoredCtcRequestLetter | null
	clientEmail: string
	clientName: string
	act: Pick<
		typeof registryActs.$inferSelect,
		"executedAt" | "title" | "parties" | "entryNumber" | "actNumber"
	> | null
	enp: { name: string; commissionNo: string | null; address: string; email: string }
}) {
	const letter = args.requestLetter
	const principals = args.act
		? (args.act.parties ?? [])
				.filter(
					party => !["witness", "enp", "notary"].includes(party.role?.trim().toLowerCase() ?? "")
				)
				.map(party => party.name?.trim())
				.filter(Boolean)
				.join(", ")
		: ""
	const requestAttachments = [
		...(letter ? ["Copy Request letter of the requesting party"] : []),
		...(letter?.attachments?.trim() ? [`Supporting documents: ${letter.attachments.trim()}`] : []),
	]
	return {
		issuedAt: args.issuedAt,
		referenceNo: args.referenceNo,
		to: {
			name: letter?.requestingPartyName?.trim() || args.clientName,
			address: letter?.address?.trim() ?? "",
			email: letter?.email?.trim() || args.clientEmail,
		},
		dateOfRequest: letter?.dateOfRequest?.trim() ?? "",
		details: {
			enpName: args.enp.name,
			commissionNo: args.enp.commissionNo?.trim() || letter?.commissionNo?.trim() || "",
			dateOfNotarization: args.act
				? LETTER_DATE.format(args.act.executedAt)
				: (letter?.dateOfNotarization?.trim() ?? ""),
			documentType: args.act?.title?.trim() || letter?.documentType?.trim() || "",
			principals: principals || letter?.principals?.trim() || "",
			enf: CTC_ENF_NAME,
			enbEntryNo:
				args.act?.entryNumber?.trim() || letter?.enbDocEntryNo?.trim() || args.act?.actNumber || "",
		},
		signatory: { name: args.enp.name, address: args.enp.address, email: args.enp.email },
		requestAttachments,
	}
}

export function ctcLetterFilename(letter: Pick<CtcLetterSnapshot, "kind" | "referenceNo">): string {
	const kind = letter.kind === "approval" ? "Notice-of-Approval" : "Notice-of-Declined-Request"
	return `${kind}-${letter.referenceNo}.pdf`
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

/** RON-126: a CTC quote has no session; this is the shell appointment's nominal length. */
export const CTC_QUOTE_DURATION_MINUTES = 30

export const CTC_BOOKING_QUOTE_MESSAGE =
	"Certified True Copy requests are quoted from the request itself after you approve it, not with a booking quote."

/**
 * RON-141: payment methods a principal may pick for a CTC quote. Direct payment needs the ENP's
 * saved details; AltPayNet needs invoicing. Cash, billing and waived are never offered.
 */
export function ctcClientPaymentChannels(opts: {
	hasExternalDetails: boolean
	canInvoice: boolean
}): Array<"external" | "altpaynet"> {
	const channels: Array<"external" | "altpaynet"> = []
	if (opts.hasExternalDetails) channels.push("external")
	if (opts.canInvoice) channels.push("altpaynet")
	return channels
}

/** RON-141: a CTC quote must offer the principal at least one way to pay. */
export const CTC_NO_PAYMENT_CHANNEL_MESSAGE =
	"Add your GCash, Maya or bank transfer details (or enable AltPayNet invoicing) before sending this quote, so the principal has a way to pay."

export const CTC_ACCEPT_QUOTE_MESSAGE =
	"Pay this Certified True Copy quote from your request. Your notary confirms the payment; there is nothing to schedule."

/**
 * RON-126: why a CTC cannot be quoted right now, or null when it can. Only an approved request
 * gets a quote, and only until it is paid. A denied request never does.
 */
export function ctcQuoteBlockedMessage(
	row: Pick<typeof documentReviewRequests.$inferSelect, "ctcStage" | "status">
): string | null {
	switch (row.ctcStage) {
		case null:
		case undefined:
			return "This is not a Certified True Copy request"
		case "received":
		case "under_review":
			return "Approve this Certified True Copy request first, then send the fee quote."
		case "denied":
			return "A denied request is not quoted and collects no payment."
		case "cancelled":
			return "This request was cancelled."
		case "paid_ready":
		case "certified_released":
			return "This request is already paid."
		case "approved_awaiting_payment":
			return row.status === "pending" || row.status === "quote_sent"
				? null
				: "This request can no longer be quoted."
	}
}
