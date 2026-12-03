import { ORPCError } from "@orpc/server"

import {
	EXTERNAL_PAYMENT_METHOD_LABELS,
	type ExternalPaymentDetails,
	type ExternalQuotePaymentSummary,
} from "@repo/contracts"
import type { paymentIntents } from "@repo/db/schema"

type PaymentIntentRow = typeof paymentIntents.$inferSelect

/** Metadata stored on `payment_intents` rows with `provider = "external"`. */
export type ExternalIntentMetadata = {
	details: ExternalPaymentDetails
	proofFileObjectId?: string | null
	referenceNo?: string | null
	proofSubmittedAt?: string | null
	/**
	 * Milliseconds left on the quote payment window when the client submitted proof.
	 * The window stays frozen until the ENP rejects the proof.
	 */
	pausedQuoteRemainingMs?: number | null
	rejectionReason?: string | null
	rejectedAt?: string | null
	confirmedByUserId?: string | null
	proofReceivedOutsidePlatform?: boolean
	proofReceivedOutsidePlatformAt?: string | null
	proofReceivedOutsidePlatformByUserId?: string | null
	proofReceiptNote?: string | null
	supersededAt?: string | null
	supersededReason?: string | null
	/** This checkout is the extra ₱50 that starts the next 30 minutes. */
	renMeetingExtension?: boolean
}

export function externalIntentMetadata(
	intent: Pick<PaymentIntentRow, "metadata">
): ExternalIntentMetadata | null {
	const meta = intent.metadata
	if (!meta || typeof meta !== "object") return null
	const details = (meta as Partial<ExternalIntentMetadata>).details
	if (!details || typeof details !== "object") return null
	return meta as ExternalIntentMetadata
}

/** Direct-to-ENP payments are billed at the quote amount, without the AltPayNet processing fee. */
export function isExternalPaymentIntent(
	intent: Pick<PaymentIntentRow, "provider"> | null | undefined
): boolean {
	return intent?.provider === "external"
}

/** Receipt "Payment option" label, e.g. "GCash (paid directly to notary)". */
export function externalPaymentBrandLabel(
	intent: Pick<PaymentIntentRow, "provider" | "metadata"> | null | undefined
): string | null {
	if (!intent || !isExternalPaymentIntent(intent)) return null
	const meta = externalIntentMetadata(intent)
	if (!meta) return null
	return `${EXTERNAL_PAYMENT_METHOD_LABELS[meta.details.method]} (paid directly to notary)`
}

/** Client/ENP-facing state of an external quote payment for payment-status responses. */
export function externalQuotePaymentSummary(
	intent: PaymentIntentRow | null
): ExternalQuotePaymentSummary | null {
	if (!intent || intent.provider !== "external") return null
	const meta = externalIntentMetadata(intent)
	if (!meta) return null
	const hasProof = Boolean(meta.proofFileObjectId)
	const proofReceived = hasProof || meta.proofReceivedOutsidePlatform === true
	const proofStatus =
		(intent.status === "processing" || intent.status === "succeeded") && proofReceived
			? "submitted"
			: meta.rejectionReason
				? "rejected"
				: "awaiting_proof"
	return {
		details: meta.details,
		proofStatus,
		referenceNo: meta.referenceNo ?? null,
		proofSubmittedAt: meta.proofSubmittedAt ?? null,
		rejectionReason: meta.rejectionReason ?? null,
		hasProof,
	}
}

export function sameExternalDetails(a: ExternalPaymentDetails, b: ExternalPaymentDetails): boolean {
	return (
		a.method === b.method &&
		a.accountName.trim() === b.accountName.trim() &&
		a.accountNumber.trim() === b.accountNumber.trim() &&
		(a.bankName?.trim() ?? "") === (b.bankName?.trim() ?? "") &&
		(a.instructions?.trim() ?? "") === (b.instructions?.trim() ?? "")
	)
}

export const EXTERNAL_QUOTE_NOT_DIRECT_MESSAGE =
	"This quote is not set up for direct payment to the ENP"

/** RON-187: distinct from the channel message when an open external intent is missing. */
export const EXTERNAL_QUOTE_NO_OPEN_PAYMENT_MESSAGE =
	"There is no open direct payment awaiting confirmation"

function requireExternalIntent(intent: PaymentIntentRow | null): {
	intent: PaymentIntentRow
	meta: ExternalIntentMetadata
} {
	const meta = intent && intent.provider === "external" ? externalIntentMetadata(intent) : null
	if (!intent || !meta) {
		throw new ORPCError("BAD_REQUEST", {
			message: intent
				? EXTERNAL_QUOTE_NOT_DIRECT_MESSAGE
				: EXTERNAL_QUOTE_NO_OPEN_PAYMENT_MESSAGE,
		})
	}
	return { intent, meta }
}

/**
 * A quote timer stays frozen once a direct-payment receipt is on the intent.
 * `processing` is a submitted proof waiting on the ENP. `pending` with a file id
 * is the gap where the upload saved and the proof form did not finish.
 */
export function externalProofPausesQuoteTimer(
	row:
		| {
				provider: string
				status: string
				purpose: string | null
				metadata: unknown
		  }
		| null
		| undefined
): boolean {
	if (!row || row.provider !== "external") return false
	if (row.status !== "processing" && row.status !== "pending") return false
	if (row.purpose !== "meeting_session") return false
	const meta = row.metadata
	if (!meta || typeof meta !== "object") return false
	const record = meta as ExternalIntentMetadata
	if (!record.details || record.renMeetingExtension) return false
	if (row.status === "processing") return true
	return Boolean(record.proofFileObjectId)
}

/** Client uploaded proof: pending → processing, or replace while still under ENP review. */
export function applyProofSubmission(
	current: PaymentIntentRow | null,
	input: { proofFileObjectId: string; referenceNo: string; pausedQuoteRemainingMs?: number },
	now: Date
): { status: "processing"; metadata: ExternalIntentMetadata } {
	const { intent, meta } = requireExternalIntent(current)
	const replacingUnderReview = intent.status === "processing" && Boolean(meta.proofFileObjectId)
	if (intent.status === "processing" && !replacingUnderReview) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Your proof of payment is already waiting for the ENP to confirm",
		})
	}
	if (!replacingUnderReview && intent.status !== "pending") {
		throw new ORPCError("BAD_REQUEST", { message: "This payment can no longer be updated" })
	}
	return {
		status: "processing",
		metadata: {
			...meta,
			proofFileObjectId: input.proofFileObjectId,
			referenceNo: input.referenceNo.trim(),
			proofSubmittedAt: now.toISOString(),
			pausedQuoteRemainingMs:
				typeof input.pausedQuoteRemainingMs === "number"
					? Math.max(0, Math.floor(input.pausedQuoteRemainingMs))
					: replacingUnderReview
						? (meta.pausedQuoteRemainingMs ?? null)
						: null,
			rejectionReason: null,
			rejectedAt: null,
		},
	}
}

/** ENP rejected the proof: processing → pending so the client can resubmit. */
export function applyProofRejection(
	current: PaymentIntentRow | null,
	reason: string,
	now: Date
): { status: "pending"; metadata: ExternalIntentMetadata } {
	const { intent, meta } = requireExternalIntent(current)
	if (
		intent.status !== "processing" ||
		(!meta.proofFileObjectId && !meta.proofReceivedOutsidePlatform)
	) {
		throw new ORPCError("BAD_REQUEST", { message: "There is no submitted proof to reject" })
	}
	return {
		status: "pending",
		metadata: {
			...meta,
			proofFileObjectId: null,
			referenceNo: null,
			proofSubmittedAt: null,
			pausedQuoteRemainingMs: null,
			rejectionReason: reason.trim(),
			rejectedAt: now.toISOString(),
		},
	}
}

/** Superadmin recorded proof received outside the client upload flow. */
export function applyExternalProofReceived(
	current: PaymentIntentRow | null,
	input: {
		referenceNo: string
		reasonEvidenceNote: string
		proofFileObjectId?: string
		actorUserId: string
	},
	now: Date
): { status: "processing"; metadata: ExternalIntentMetadata } {
	const { intent, meta } = requireExternalIntent(current)
	if (meta.renMeetingExtension) {
		throw new ORPCError("BAD_REQUEST", {
			message: "This recovery action is only for quote payments",
		})
	}
	if (intent.status !== "pending") {
		throw new ORPCError("BAD_REQUEST", { message: "This payment is no longer awaiting proof" })
	}
	return {
		status: "processing",
		metadata: {
			...meta,
			proofFileObjectId: input.proofFileObjectId ?? meta.proofFileObjectId ?? null,
			referenceNo: input.referenceNo.trim(),
			proofSubmittedAt: now.toISOString(),
			proofReceivedOutsidePlatform: true,
			proofReceivedOutsidePlatformAt: now.toISOString(),
			proofReceivedOutsidePlatformByUserId: input.actorUserId,
			proofReceiptNote: input.reasonEvidenceNote.trim(),
			rejectionReason: null,
			rejectedAt: null,
		},
	}
}

/** ENP may only confirm once the client has submitted proof. */
export function assertCanConfirmExternalPayment(
	current: PaymentIntentRow | null
): PaymentIntentRow {
	const { intent, meta } = requireExternalIntent(current)
	if (
		intent.status !== "processing" ||
		(!meta.proofFileObjectId && !meta.proofReceivedOutsidePlatform)
	) {
		throw new ORPCError("BAD_REQUEST", {
			message: "The client has not submitted proof of payment yet",
		})
	}
	return intent
}
