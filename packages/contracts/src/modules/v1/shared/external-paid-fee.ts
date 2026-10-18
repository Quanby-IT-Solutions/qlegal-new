import { type z } from "zod"

import { resolveQuotedFeeAndEdst } from "../appointments/edst.schema.js"

export const EXTERNAL_PAID_FEE_REQUIRED_MESSAGE =
	"Enter the fee the client already paid outside QLegal."

export const EXTERNAL_PAID_FEE_NOT_ALLOWED_MESSAGE =
	"Remove the externally paid fee when the client still owes a fee on QLegal."

export function platformFeePhpFromQuoteLines(
	lineItems: { feePhp: number; edstCount?: number }[]
): number {
	return lineItems.reduce(
		(sum, line) => sum + resolveQuotedFeeAndEdst(line.feePhp, line.edstCount ?? 0).feePhp,
		0
	)
}

/**
 * Platform fee from a send-quote payload.
 * `null` when there are no line items and no consultation fee was submitted —
 * the service may still fall back to a stored consultation fee.
 */
export function platformFeePhpFromQuoteInput(input: {
	lineItems: { feePhp: number; edstCount?: number }[]
	consultationFeePhp?: number | null
}): number | null {
	if (input.lineItems.length > 0) return platformFeePhpFromQuoteLines(input.lineItems)
	if (typeof input.consultationFeePhp === "number") {
		return input.consultationFeePhp > 0 ? Math.floor(input.consultationFeePhp) : 0
	}
	return null
}

export function externalPaidFeeQuoteIssue(input: {
	platformTotalPhp: number
	externalPaidFeePhp?: number | null
}): { path: "externalPaidFeePhp"; message: string } | null {
	const raw = input.externalPaidFeePhp
	if (input.platformTotalPhp > 0) {
		if (raw !== undefined && raw !== null) {
			return { path: "externalPaidFeePhp", message: EXTERNAL_PAID_FEE_NOT_ALLOWED_MESSAGE }
		}
		return null
	}
	if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1) {
		return { path: "externalPaidFeePhp", message: EXTERNAL_PAID_FEE_REQUIRED_MESSAGE }
	}
	return null
}

/** Amount already paid outside QLegal, or null when the client still owes a platform fee. */
export function resolveQuoteExternalPaidFeePhp(input: {
	platformTotalPhp: number
	externalPaidFeePhp?: number | null
}): number | null {
	const issue = externalPaidFeeQuoteIssue(input)
	if (issue) throw new Error(issue.message)
	return input.platformTotalPhp > 0 ? null : input.externalPaidFeePhp!
}

export function refineExternalPaidFeeForQuote(
	value: {
		lineItems: { feePhp: number; edstCount?: number }[]
		consultationFeePhp?: number | null
		externalPaidFeePhp?: number | null
	},
	ctx: z.RefinementCtx
) {
	const platformTotalPhp = platformFeePhpFromQuoteInput(value)
	if (platformTotalPhp === null) return
	const issue = externalPaidFeeQuoteIssue({
		platformTotalPhp,
		externalPaidFeePhp: value.externalPaidFeePhp,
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
 * `0` is a platform-free quote and still requires an externally paid fee.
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
