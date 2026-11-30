import { z } from "zod"

/**
 * How the client pays an ENP quote: PayMongo (platform hosted checkout), AltPayNet (e-Snapped
 * e-invoice), directly to the ENP, cash collected by the notary, a billing arrangement that is
 * ₱0 on the platform and paid outside QLegal, or a waived notarial fee where nothing is collected.
 *
 * PayMongo collects to the platform merchant account; ENP PayMongo wallets / payouts are separate.
 */
export const QuotePaymentChannelEnum = z.enum([
	"paymongo",
	"altpaynet",
	"external",
	"cash",
	"billing_arrangement",
	"waived",
])

/** Channels the client may pick after the ENP sends a quote without locking a method. */
export const ClientSelectableQuotePaymentChannelEnum = z.enum([
	"paymongo",
	"altpaynet",
	"external",
	"cash",
])

export const ExternalPaymentMethodEnum = z.enum(["gcash", "maya", "bank_transfer"])

export const EXTERNAL_PAYMENT_METHOD_LABELS: Record<
	z.infer<typeof ExternalPaymentMethodEnum>,
	string
> = {
	gcash: "GCash",
	maya: "Maya",
	bank_transfer: "Bank transfer",
}

const PH_MOBILE_REGEX = /^09\d{9}$/
const BANK_ACCOUNT_REGEX = /^[\d-]{4,30}$/

/** ENP's own account the client pays into for an external quote payment. */
export const ExternalPaymentDetailsSchema = z
	.object({
		method: ExternalPaymentMethodEnum,
		accountName: z.string().trim().min(1, "Account name is required").max(120),
		accountNumber: z.string().trim().min(1, "Account number is required"),
		bankName: z.string().trim().max(120).optional(),
		instructions: z.string().trim().max(500).optional(),
	})
	.superRefine((val, ctx) => {
		if (val.method === "bank_transfer") {
			if (!BANK_ACCOUNT_REGEX.test(val.accountNumber)) {
				ctx.addIssue({
					code: "custom",
					message: "Account number must be 4 to 30 digits (dashes allowed)",
					path: ["accountNumber"],
				})
			}
			if (!val.bankName?.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "Bank name is required for bank transfer",
					path: ["bankName"],
				})
			}
		} else if (!PH_MOBILE_REGEX.test(val.accountNumber)) {
			ctx.addIssue({
				code: "custom",
				message: "Mobile number must be in 09XXXXXXXXX format",
				path: ["accountNumber"],
			})
		}
	})

export const ExternalPaymentProofStatusEnum = z.enum(["awaiting_proof", "submitted", "rejected"])

/** Client-facing state of an external quote payment (proof upload → ENP review). */
export const ExternalQuotePaymentSummarySchema = z.object({
	details: ExternalPaymentDetailsSchema,
	proofStatus: ExternalPaymentProofStatusEnum,
	referenceNo: z.string().nullable(),
	proofSubmittedAt: z.string().nullable(),
	rejectionReason: z.string().nullable(),
	hasProof: z.boolean(),
})

/** Adds `paymentChannel` + `externalPayment` validation to a send-quote input. */
export function refineQuotePaymentChannel(
	val: { paymentChannel?: z.infer<typeof QuotePaymentChannelEnum>; externalPayment?: unknown },
	ctx: z.RefinementCtx
) {
	if (val.paymentChannel === "external" && !val.externalPayment) {
		ctx.addIssue({
			code: "custom",
			message: "Payment details are required for external payment",
			path: ["externalPayment"],
		})
	}
}

export type QuotePaymentChannel = z.infer<typeof QuotePaymentChannelEnum>
export type ClientSelectableQuotePaymentChannel = z.infer<
	typeof ClientSelectableQuotePaymentChannelEnum
>
export type ExternalPaymentMethod = z.infer<typeof ExternalPaymentMethodEnum>
export type ExternalPaymentDetails = z.infer<typeof ExternalPaymentDetailsSchema>
export type ExternalPaymentProofStatus = z.infer<typeof ExternalPaymentProofStatusEnum>
export type ExternalQuotePaymentSummary = z.infer<typeof ExternalQuotePaymentSummarySchema>
