import { ORPCError } from "@orpc/server"

import type { ExternalTokenPurchaseSummary } from "@repo/contracts"
import type { paymentIntents } from "@repo/db/schema"

type PaymentIntentRow = typeof paymentIntents.$inferSelect

export const EXTERNAL_TOKEN_PURCHASE_BRAND_LABEL = "Bank transfer to Quanby"

/** Metadata on `token_purchase` intents with `provider = "external"` (paid to Quanby's bank). */
export type ExternalTokenPurchaseMetadata = {
	tokensToCredit?: number
	workspaceSubOrgId?: string
	paymentBrandLabel?: string
	proofFileObjectId?: string | null
	referenceNo?: string | null
	proofSubmittedAt?: string | null
	rejectionReason?: string | null
	rejectedAt?: string | null
	rejectedByUserId?: string | null
	confirmedByUserId?: string | null
	confirmedAt?: string | null
	/** Postpaid statement total when this transfer is toward a monthly bill. */
	statementAmountPhp?: number
	/** Already confirmed toward the statement before this transfer. */
	amountPaidPhp?: number
	/** Pesos the superadmin recorded from this proof. */
	amountReceivedPhp?: number
	postpaidStatementId?: string
}

/** Bank transfer to Quanby for a Qredit purchase or a monthly postpaid statement. */
export function isQuanbyBankTransfer(
	intent: Pick<PaymentIntentRow, "provider" | "purpose"> | null | undefined
): boolean {
	return (
		intent?.provider === "external" &&
		(intent.purpose === "token_purchase" || intent.purpose === "postpaid_statement")
	)
}

export function isExternalTokenPurchase(
	intent: Pick<PaymentIntentRow, "provider" | "purpose"> | null | undefined
): boolean {
	return intent?.purpose === "token_purchase" && intent.provider === "external"
}

export function externalTokenPurchaseMetadata(
	intent: Pick<PaymentIntentRow, "metadata">
): ExternalTokenPurchaseMetadata {
	const meta = intent.metadata
	return meta && typeof meta === "object" ? (meta as ExternalTokenPurchaseMetadata) : {}
}

export function externalTokenPurchaseSummary(
	intent: PaymentIntentRow | null
): ExternalTokenPurchaseSummary | null {
	if (!intent || !isQuanbyBankTransfer(intent)) return null
	const meta = externalTokenPurchaseMetadata(intent)
	const hasProof = Boolean(meta.proofFileObjectId)
	const proofStatus =
		intent.status === "succeeded"
			? "confirmed"
			: intent.status === "processing" && hasProof
				? "submitted"
				: meta.rejectionReason
					? "rejected"
					: "awaiting_proof"
	return {
		proofStatus,
		referenceNo: meta.referenceNo ?? null,
		proofSubmittedAt: meta.proofSubmittedAt ?? null,
		rejectionReason: meta.rejectionReason ?? null,
		hasProof,
	}
}

function requireExternalTokenPurchase(intent: PaymentIntentRow | null): {
	intent: PaymentIntentRow
	meta: ExternalTokenPurchaseMetadata
} {
	if (!intent || !isQuanbyBankTransfer(intent)) {
		throw new ORPCError("BAD_REQUEST", {
			message: "This payment is not a bank transfer to Quanby",
		})
	}
	return { intent, meta: externalTokenPurchaseMetadata(intent) }
}

/** ENP uploaded proof of the bank transfer: pending → processing. */
export function applyTokenPurchaseProofSubmission(
	current: PaymentIntentRow | null,
	input: { proofFileObjectId: string; referenceNo: string },
	now: Date
): { status: "processing"; metadata: ExternalTokenPurchaseMetadata } {
	const { intent, meta } = requireExternalTokenPurchase(current)
	if (intent.status === "processing") {
		throw new ORPCError("BAD_REQUEST", {
			message: "Your proof of payment is already waiting for Quanby to confirm",
		})
	}
	if (intent.status !== "pending") {
		throw new ORPCError("BAD_REQUEST", { message: "This purchase can no longer be updated" })
	}
	return {
		status: "processing",
		metadata: {
			...meta,
			proofFileObjectId: input.proofFileObjectId,
			referenceNo: input.referenceNo.trim(),
			proofSubmittedAt: now.toISOString(),
			rejectionReason: null,
			rejectedAt: null,
			rejectedByUserId: null,
		},
	}
}

/** Super admin rejected the proof: processing → pending so the ENP can resubmit. */
export function applyTokenPurchaseProofRejection(
	current: PaymentIntentRow | null,
	input: { reason: string; rejectedByUserId: string },
	now: Date
): { status: "pending"; metadata: ExternalTokenPurchaseMetadata } {
	const { intent, meta } = requireExternalTokenPurchase(current)
	if (intent.status !== "processing" || !meta.proofFileObjectId) {
		throw new ORPCError("BAD_REQUEST", { message: "There is no submitted proof to reject" })
	}
	return {
		status: "pending",
		metadata: {
			...meta,
			proofFileObjectId: null,
			referenceNo: null,
			proofSubmittedAt: null,
			rejectionReason: input.reason.trim(),
			rejectedAt: now.toISOString(),
			rejectedByUserId: input.rejectedByUserId,
		},
	}
}

/** Super admin may only confirm a transfer whose proof is under review. */
export function assertCanConfirmTokenPurchase(current: PaymentIntentRow | null): PaymentIntentRow {
	const { intent, meta } = requireExternalTokenPurchase(current)
	if (intent.status !== "processing" || !meta.proofFileObjectId) {
		throw new ORPCError("BAD_REQUEST", {
			message: "The ENP has not submitted proof of payment for this purchase",
		})
	}
	return intent
}

/** ENP may cancel a transfer until its proof is under review. */
export function assertCanCancelTokenPurchase(current: PaymentIntentRow | null): PaymentIntentRow {
	const { intent } = requireExternalTokenPurchase(current)
	if (intent.status === "processing") {
		throw new ORPCError("BAD_REQUEST", {
			message: "Your proof of payment is under review and can't be cancelled",
		})
	}
	if (intent.status !== "pending") {
		throw new ORPCError("BAD_REQUEST", { message: "This purchase can no longer be cancelled" })
	}
	return intent
}
