import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	ListMyNotarioBillingInvoicesInputSchema,
	ListMyNotarioBillingInvoicesResultSchema,
	ReportNotarioBillingPaymentInputSchema,
} from "./notario-billing.schema.js"

export const notarioBillingContract = {
	listMyInvoices: oc
		.route({
			method: "GET",
			path: "/notario-billing/invoices",
			summary: "List invoices pushed from Notario Billing for the signed-in ENP",
			tags: ["Notario Billing"],
		})
		.input(ListMyNotarioBillingInvoicesInputSchema)
		.output(ListMyNotarioBillingInvoicesResultSchema),

	reportPayment: oc
		.route({
			method: "POST",
			path: "/notario-billing/invoices/{invoiceNumber}/report-payment",
			summary:
				"Tell Notario Billing that this invoice was paid on NotarioPH (skip if PayMongo already notified billing)",
			tags: ["Notario Billing"],
		})
		.input(ReportNotarioBillingPaymentInputSchema)
		.output(z.object({ ok: z.literal(true) })),
}
