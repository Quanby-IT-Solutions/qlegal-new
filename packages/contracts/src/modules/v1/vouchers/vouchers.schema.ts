import { z } from "zod"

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
