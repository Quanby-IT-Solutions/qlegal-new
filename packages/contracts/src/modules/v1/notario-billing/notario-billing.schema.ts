import { z } from "zod"

export const NotarioBillingInvoiceStatusEnum = z.enum(["issued", "paid", "void", "overdue"])

export const NotarioBillingInvoiceLineSchema = z.object({
	description: z.string(),
	quantity: z.number().int(),
	/** PHP with centavos allowed (2 dp). */
	unitPricePhp: z.number(),
	amountPhp: z.number(),
})

export const NotarioBillingInvoiceSchema = z.object({
	id: z.string().min(1),
	invoiceNumber: z.string().min(1),
	status: NotarioBillingInvoiceStatusEnum,
	periodStart: z.string().nullable(),
	periodEnd: z.string().nullable(),
	dueAt: z.string().nullable(),
	issuedAt: z.string().nullable(),
	/** PHP with centavos allowed (2 dp). */
	subtotalPhp: z.number(),
	vatPhp: z.number(),
	totalPhp: z.number(),
	currency: z.string(),
	payUrl: z.string().nullable(),
	qrCodeUrl: z.string().nullable(),
	publicUrl: z.string().nullable(),
	lines: z.array(NotarioBillingInvoiceLineSchema),
})

export const ListMyNotarioBillingInvoicesInputSchema = z.object({
	/** Query strings arrive as text — coerce like other list endpoints. */
	limit: z.coerce.number().int().min(1).max(100).optional().default(20),
})

export const ListMyNotarioBillingInvoicesResultSchema = z.object({
	items: z.array(NotarioBillingInvoiceSchema),
})

export const ReportNotarioBillingPaymentInputSchema = z.object({
	invoiceNumber: z.string().min(1),
})

export type NotarioBillingInvoice = z.infer<typeof NotarioBillingInvoiceSchema>
export type ListMyNotarioBillingInvoicesInput = z.infer<
	typeof ListMyNotarioBillingInvoicesInputSchema
>
export type ListMyNotarioBillingInvoicesResult = z.infer<
	typeof ListMyNotarioBillingInvoicesResultSchema
>
export type ReportNotarioBillingPaymentInput = z.infer<
	typeof ReportNotarioBillingPaymentInputSchema
>
