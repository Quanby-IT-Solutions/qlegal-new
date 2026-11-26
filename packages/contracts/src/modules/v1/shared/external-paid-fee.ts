import { type z } from "zod"

import { resolveQuotedFeeAndEdst } from "../appointments/edst.schema.js"

export const EXTERNAL_PAID_FEE_REQUIRED_MESSAGE =
	"Enter the fee the client already paid outside QLegal."

export const BILLING_ARRANGEMENT_PLATFORM_FEE_MESSAGE =
	"A billing arrangement is ₱0 on the platform. Enter the fee the client paid outside QLegal."

/** One-transaction billing arrangement: book prices on documents, client still pays ₱0. */
export const BILLING_ARRANGEMENT_ONE_TRANSACTION_FEE_REQUIRED_MESSAGE =
	"Enter the notarial book price for this one-transaction billing arrangement."

export const EXTERNAL_PAID_FEE_NOT_ALLOWED_MESSAGE =
	"Remove the externally paid fee when the client still owes a fee on QLegal."

export const WAIVED_FEE_PLATFORM_BALANCE_MESSAGE =
	"A waived notarial fee is ₱0. Remove any amount the client still owes on QLegal."

export const WAIVED_FEE_OUTSIDE_AMOUNT_MESSAGE =
	"Remove the outside fee when the notarial fee is waived."

export function platformFeePhpFromQuoteLines(
	lineItems: { feePhp: number; edstCount?: number; edstAmountPhp?: number }[]
): number {
	return lineItems.reduce(
		(sum, line) =>
			sum +
			resolveQuotedFeeAndEdst(line.feePhp, line.edstCount ?? 0, line.edstAmountPhp ?? 0).feePhp,
		0
	)
}

/**
 * Platform fee from a send-quote payload.
 * `null` when there are no line items and no consultation fee was submitted —
 * the service may still fall back to a stored consultation fee.
 */
export function platformFeePhpFromQuoteInput(input: {
	lineItems: { feePhp: number; edstCount?: number; edstAmountPhp?: number }[]
	consultationFeePhp?: number | null
}): number | null {
	if (input.lineItems.length > 0) return platformFeePhpFromQuoteLines(input.lineItems)
	if (typeof input.consultationFeePhp === "number") {
		return input.consultationFeePhp > 0 ? Math.floor(input.consultationFeePhp) : 0
	}
	return null
}

function outsideAmountIssue(
	raw: number | null | undefined
): { path: "externalPaidFeePhp"; message: string } | null {
	if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1) {
		return { path: "externalPaidFeePhp", message: EXTERNAL_PAID_FEE_REQUIRED_MESSAGE }
	}
	return null
}

export const BILLING_ARRANGEMENT_ONE_TRANSACTION_REMOVED_MESSAGE =
	"Billing arrangement uses a company monthly retainer only. Remove the outside fee amount."

/**
 * A ₱0 quote with no payment channel still needs an outside amount.
 * Waive, quote statement, and a retainer-backed billing arrangement do not.
 * Billing arrangement must omit externalPaidFeePhp (company monthly retainer only).
 */
export function externalPaidFeeQuoteIssue(input: {
	platformTotalPhp: number
	externalPaidFeePhp?: number | null
	paymentChannel?: string | null
}): { path: "externalPaidFeePhp"; message: string } | null {
	const raw = input.externalPaidFeePhp
	if (input.paymentChannel === "billing_arrangement") {
		if (raw === undefined || raw === null) return null
		return {
			path: "externalPaidFeePhp",
			message: BILLING_ARRANGEMENT_ONE_TRANSACTION_REMOVED_MESSAGE,
		}
	}
	if (input.platformTotalPhp > 0) {
		if (raw !== undefined && raw !== null) {
			return { path: "externalPaidFeePhp", message: EXTERNAL_PAID_FEE_NOT_ALLOWED_MESSAGE }
		}
		return null
	}
	// ₱0 quotes: outside fee is optional (omitted channel → client Accept / waived).
	if (raw === undefined || raw === null) return null
	return outsideAmountIssue(raw)
}

/** Amount already paid outside QLegal, or null when the client still owes a platform fee or the fee is waived. */
export function resolveQuoteExternalPaidFeePhp(input: {
	platformTotalPhp: number
	externalPaidFeePhp?: number | null
	paymentChannel?: string | null
}): number | null {
	if (input.paymentChannel === "waived") {
		if (input.platformTotalPhp > 0) throw new Error(WAIVED_FEE_PLATFORM_BALANCE_MESSAGE)
		if (input.externalPaidFeePhp !== undefined && input.externalPaidFeePhp !== null) {
			throw new Error(WAIVED_FEE_OUTSIDE_AMOUNT_MESSAGE)
		}
		return null
	}
	if (input.paymentChannel === "billing_arrangement") {
		const raw = input.externalPaidFeePhp
		if (raw !== undefined && raw !== null) {
			throw new Error(BILLING_ARRANGEMENT_ONE_TRANSACTION_REMOVED_MESSAGE)
		}
		return null
	}
	const issue = externalPaidFeeQuoteIssue(input)
	if (issue) throw new Error(issue.message)
	if (input.platformTotalPhp > 0) return null
	return input.externalPaidFeePhp ?? null
}

/**
 * Billing arrangement never collects on the platform and uses a company monthly retainer only.
 * Rejects arrangement quotes that still send externalPaidFeePhp (legacy one-transaction).
 */
export function refineBillingArrangementPlatformFee(
	value: {
		paymentChannel?: string
		lineItems: { feePhp: number; edstCount?: number; edstAmountPhp?: number }[]
		consultationFeePhp?: number | null
		externalPaidFeePhp?: number | null
		billingCompanyId?: string | null
	},
	ctx: z.RefinementCtx
) {
	if (value.paymentChannel !== "billing_arrangement") return
	const raw = value.externalPaidFeePhp
	if (raw !== undefined && raw !== null) {
		ctx.addIssue({
			code: "custom",
			message: BILLING_ARRANGEMENT_ONE_TRANSACTION_REMOVED_MESSAGE,
			path: ["externalPaidFeePhp"],
		})
	}
	const companyId = value.billingCompanyId?.trim()
	if (!companyId) {
		ctx.addIssue({
			code: "custom",
			message: "Select a billing company with a monthly retainer.",
			path: ["billingCompanyId"],
		})
	}
}

/** A waived quote collects nothing: platform total ₱0 and no outside amount. */
export function refineWaivedNotarialFee(
	value: {
		paymentChannel?: string
		lineItems: { feePhp: number; edstCount?: number; edstAmountPhp?: number }[]
		consultationFeePhp?: number | null
		externalPaidFeePhp?: number | null
	},
	ctx: z.RefinementCtx
) {
	if (value.paymentChannel !== "waived") return
	const platformTotalPhp = platformFeePhpFromQuoteInput(value)
	if (platformTotalPhp !== null && platformTotalPhp > 0) {
		ctx.addIssue({
			code: "custom",
			message: WAIVED_FEE_PLATFORM_BALANCE_MESSAGE,
			path: ["paymentChannel"],
		})
	}
	if (value.externalPaidFeePhp !== undefined && value.externalPaidFeePhp !== null) {
		ctx.addIssue({
			code: "custom",
			message: WAIVED_FEE_OUTSIDE_AMOUNT_MESSAGE,
			path: ["externalPaidFeePhp"],
		})
	}
}

export function refineExternalPaidFeeForQuote(
	value: {
		paymentChannel?: string
		lineItems: { feePhp: number; edstCount?: number; edstAmountPhp?: number }[]
		consultationFeePhp?: number | null
		externalPaidFeePhp?: number | null
	},
	ctx: z.RefinementCtx
) {
	if (value.paymentChannel === "waived") return
	const platformTotalPhp = platformFeePhpFromQuoteInput(value)
	if (platformTotalPhp === null) return
	const issue = externalPaidFeeQuoteIssue({
		platformTotalPhp,
		externalPaidFeePhp: value.externalPaidFeePhp,
		paymentChannel: value.paymentChannel,
	})
	if (!issue) return
	ctx.addIssue({
		code: "custom",
		message: issue.message,
		path: [issue.path],
	})
}

/**
 * Consultation fee stored on a review with no documents.
 * `0` is a platform-free quote. A billing arrangement still needs an outside amount.
 * A waiver or a quote statement does not.
 * `null` when the quote has documents (fees live on the files).
 */
export function resolveConsultationPlatformFeePhp(input: {
	hasDocuments: boolean
	isConsultation: boolean
	consultationFeePhp?: number | null
	existingQuoteFeePhp?: number | null
}): number | null {
	if (input.hasDocuments || !input.isConsultation) return null
	if (typeof input.consultationFeePhp === "number" && input.consultationFeePhp > 0) {
		return Math.floor(input.consultationFeePhp)
	}
	if (
		(input.consultationFeePhp === undefined || input.consultationFeePhp === null) &&
		typeof input.existingQuoteFeePhp === "number" &&
		input.existingQuoteFeePhp > 0
	) {
		return Math.floor(input.existingQuoteFeePhp)
	}
	return 0
}
