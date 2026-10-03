import { z } from "zod"

/**
 * Billeroo Voucher API — inbound notification webhooks + outbound request schemas.
 * Docs: https://documenter.getpostman.com/view/30081999/2sBXVcntNE
 */

/** POST Notification Webhook for Voucher Redeem — Billeroo → integrator. */
export const BillerooVoucherRedeemWebhookSchema = z.object({
	timestamp: z.string().min(1),
	transactionReference: z.string().min(1),
	companyCode: z.string().min(1),
	/** Billeroo sends a number here but a string on Inquire Redeem; accept both. */
	voucherAmount: z.union([z.number(), z.string()]).optional(),
	voucherReference: z.union([z.string().min(1), z.array(z.string())]).optional(),
	statusCode: z.string().min(1),
	statusDescription: z.string().optional(),
})

/**
 * POST Notification Webhook for Generate Voucher — Billeroo → integrator.
 * The docs describe `{ timestamp, invoiceReference, invoiceAmount, voucherCount, companyCode }`,
 * but Billeroo's test API sends `{ reference, status: "PAID" }` where `reference` is our
 * purchase-request merchant reference. Accept either shape.
 */
export const BillerooVoucherGenerateWebhookSchema = z
	.object({
		timestamp: z.string().optional(),
		invoiceReference: z.string().min(1).optional(),
		invoiceAmount: z.coerce.number().optional(),
		voucherCount: z.coerce.number().optional(),
		companyCode: z.string().min(1).optional(),
		reference: z.string().min(1).optional(),
		status: z.string().optional(),
	})
	.refine(p => Boolean(p.invoiceReference || p.reference), {
		message: "invoiceReference or reference is required",
		path: ["reference"],
	})

export const BillerooVoucherWebhookAckSchema = z.object({
	ok: z.literal(true),
})

/** PUT /voucher/company — upsert ENP merchant companies. */
export const BillerooCompanyUpsertItemSchema = z.object({
	code: z.string().min(1),
	email: z.string().min(1),
	name: z.string().min(1),
	status: z.number().int(),
})

/** PUT body: `{ data: Company[] }` (matches Billeroo Postman / working curl). */
export const BillerooCompanyUpsertRequestSchema = z.object({
	data: z.array(BillerooCompanyUpsertItemSchema).min(1),
})

export const BillerooCompanyUpsertResponseSchema = z.object({
	timestamp: z.string().optional(),
	status: z.number().optional(),
	message: z.string().optional(),
	path: z.string().optional(),
	data: z.union([z.string(), z.unknown()]).optional(),
})

/** POST /voucher/purchase-request — create invoice before TLPE checkout. */
export const BillerooPurchaseRequestBodySchema = z.object({
	companyCode: z.string().min(1),
	companyName: z.string().min(1),
	contact: z.string().min(1),
	email: z.string().min(1),
	firstName: z.string().min(1),
	lastName: z.string().min(1),
	reference: z.string().min(1),
	totalAmount: z.number(),
	voucherCount: z.number().int().positive(),
	voucherFee: z.number().positive(),
})

export const BillerooPurchaseRequestResponseDataSchema = z.object({
	code: z.string().optional(),
	message: z.string().optional(),
	timestamp: z.string().optional(),
	/** Billeroo invoice reference (e.g. INV-000658). */
	reference: z.string().min(1),
	merchantReference: z.string().optional(),
})

export const BillerooPurchaseRequestResponseSchema = z.object({
	timestamp: z.string().optional(),
	status: z.number().optional(),
	message: z.string().optional(),
	path: z.string().optional(),
	data: BillerooPurchaseRequestResponseDataSchema,
})

export type BillerooVoucherRedeemWebhook = z.infer<typeof BillerooVoucherRedeemWebhookSchema>
export type BillerooVoucherGenerateWebhook = z.infer<typeof BillerooVoucherGenerateWebhookSchema>
export type BillerooVoucherWebhookAck = z.infer<typeof BillerooVoucherWebhookAckSchema>
export type BillerooCompanyUpsertItem = z.infer<typeof BillerooCompanyUpsertItemSchema>
export type BillerooCompanyUpsertRequest = z.infer<typeof BillerooCompanyUpsertRequestSchema>
export type BillerooPurchaseRequestBody = z.infer<typeof BillerooPurchaseRequestBodySchema>
export type BillerooPurchaseRequestResponse = z.infer<typeof BillerooPurchaseRequestResponseSchema>
export type BillerooPurchaseRequestResponseData = z.infer<
	typeof BillerooPurchaseRequestResponseDataSchema
>


/** Uppercase, no ambiguous characters (0/O, 1/I). */
export const QREDIT_VOUCHER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
export const QREDIT_VOUCHER_CODE_LENGTH = 6
export const QREDIT_VOUCHER_MAX_BATCH = 500
export const QREDIT_VOUCHER_MAX_QREDITS = 10_000

export const QreditVoucherStatusSchema = z.enum(["active", "redeemed", "revoked"])

export const QreditVoucherSchema = z.object({
	id: z.string(),
	code: z.string(),
	qredits: z.number().int(),
	batchId: z.string(),
	label: z.string().nullable(),
	status: QreditVoucherStatusSchema,
	createdAt: z.string(),
	redeemedAt: z.string().nullable(),
	redeemedBy: z
		.object({
			userId: z.string(),
			name: z.string().nullable(),
			email: z.string().nullable(),
		})
		.nullable(),
	revokedAt: z.string().nullable(),
})

export const GenerateQreditVouchersInputSchema = z.object({
	count: z.coerce.number().int().min(1).max(QREDIT_VOUCHER_MAX_BATCH),
	qredits: z.coerce.number().int().min(1).max(QREDIT_VOUCHER_MAX_QREDITS),
	label: z.string().trim().max(120).optional(),
})

export const GenerateQreditVouchersResultSchema = z.object({
	batchId: z.string(),
	vouchers: z.array(QreditVoucherSchema),
})

export const ListQreditVouchersInputSchema = z.object({
	status: z.enum(["all", "active", "redeemed", "revoked"]).optional().default("all"),
	search: z.string().trim().max(120).optional(),
	limit: z.coerce.number().int().min(1).max(500).optional().default(100),
	offset: z.coerce.number().int().min(0).optional().default(0),
})

export const ListQreditVouchersResultSchema = z.object({
	items: z.array(QreditVoucherSchema),
	total: z.number().int(),
})

export const RevokeQreditVoucherInputSchema = z.object({
	id: z.string().min(1),
})

export const RedeemQreditVoucherInputSchema = z.object({
	code: z
		.string()
		.transform(v => v.replace(/[\s-]/g, "").toUpperCase())
		.pipe(
			z
				.string()
				.length(QREDIT_VOUCHER_CODE_LENGTH, "Voucher codes are 6 characters.")
				.regex(/^[A-Z0-9]+$/, "Voucher codes contain only letters and numbers.")
		),
})

export const RedeemQreditVoucherResultSchema = z.object({
	code: z.string(),
	qredits: z.number().int(),
	availableTokens: z.number().int(),
	tokenDebt: z.number().int(),
	debtRepaid: z.number().int(),
})

export type QreditVoucher = z.infer<typeof QreditVoucherSchema>
export type QreditVoucherStatus = z.infer<typeof QreditVoucherStatusSchema>
export type GenerateQreditVouchersInput = z.infer<typeof GenerateQreditVouchersInputSchema>
export type GenerateQreditVouchersResult = z.infer<typeof GenerateQreditVouchersResultSchema>
export type ListQreditVouchersInput = z.infer<typeof ListQreditVouchersInputSchema>
export type ListQreditVouchersResult = z.infer<typeof ListQreditVouchersResultSchema>
export type RedeemQreditVoucherResult = z.infer<typeof RedeemQreditVoucherResultSchema>
