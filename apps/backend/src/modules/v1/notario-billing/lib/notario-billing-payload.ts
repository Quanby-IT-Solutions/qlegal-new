import type { NotarioBillingInvoiceStatus } from "@repo/db/schema"

export type NotarioBillingWebhookEventType = "invoice.issued" | "invoice.reminder"

export type NotarioBillingInvoiceLine = {
	description: string
	quantity: number
	unitPricePhp: number
	amountPhp: number
}

export type ParsedNotarioBillingInvoice = {
	eventId: string
	eventType: NotarioBillingWebhookEventType
	invoiceNumber: string
	enpId: string | null
	enpEmail: string | null
	status: NotarioBillingInvoiceStatus
	periodStart: Date | null
	periodEnd: Date | null
	dueAt: Date | null
	issuedAt: Date | null
	subtotalPhp: number
	vatPhp: number
	totalPhp: number
	currency: string
	payUrl: string | null
	qrCodeUrl: string | null
	publicUrl: string | null
	lines: NotarioBillingInvoiceLine[]
	raw: Record<string, unknown>
}

function asRecord(value: unknown): Record<string, unknown> | null {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null
}

function pickString(...values: unknown[]): string | null {
	for (const value of values) {
		if (typeof value === "string" && value.trim()) return value.trim()
	}
	return null
}

function pickInt(...values: unknown[]): number | null {
	for (const value of values) {
		if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value)
		if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
			return Math.trunc(Number(value))
		}
	}
	return null
}

/** Money in PHP — keep centavos (2 dp), never truncate to whole pesos. */
function pickMoney(...values: unknown[]): number | null {
	for (const value of values) {
		const n =
			typeof value === "number"
				? value
				: typeof value === "string" && value.trim()
					? Number(value)
					: NaN
		if (!Number.isFinite(n)) continue
		return Math.round(n * 100) / 100
	}
	return null
}

function pickDate(...values: unknown[]): Date | null {
	for (const value of values) {
		if (value instanceof Date && !Number.isNaN(value.getTime())) return value
		if (typeof value === "string" && value.trim()) {
			const d = new Date(value)
			if (!Number.isNaN(d.getTime())) return d
		}
	}
	return null
}

function parseLines(value: unknown): NotarioBillingInvoiceLine[] {
	if (!Array.isArray(value)) return []
	const lines: NotarioBillingInvoiceLine[] = []
	for (const item of value) {
		const row = asRecord(item)
		if (!row) continue
		const description = pickString(row.description, row.label) ?? "Charge"
		const quantity = pickInt(row.quantity, row.qty, row.qredits) ?? 1
		const unitPricePhp = pickMoney(row.unit_price_php, row.unitPricePhp, row.unit_price) ?? 0
		const amountPhp =
			pickMoney(row.amount_php, row.amountPhp, row.amount) ??
			Math.round(quantity * unitPricePhp * 100) / 100
		lines.push({ description, quantity, unitPricePhp, amountPhp })
	}
	return lines
}

function parseStatus(value: unknown): NotarioBillingInvoiceStatus {
	const raw = typeof value === "string" ? value.trim().toLowerCase() : ""
	if (raw === "paid" || raw === "void" || raw === "overdue") return raw
	return "issued"
}

/**
 * Accepts the billing webhook body. Field names may be snake_case or camelCase.
 * Required: event_id, event (invoice.issued | invoice.reminder), and invoice number
 * under data.invoice_number / data.number / invoice_number.
 */
export function parseNotarioBillingWebhookPayload(json: unknown): ParsedNotarioBillingInvoice {
	const root = asRecord(json)
	if (!root) throw new Error("Webhook body must be a JSON object")

	const eventId = pickString(root.event_id, root.eventId, root.id)
	if (!eventId) throw new Error("Missing event_id")

	const eventTypeRaw = pickString(root.event, root.event_type, root.type)
	if (eventTypeRaw !== "invoice.issued" && eventTypeRaw !== "invoice.reminder") {
		throw new Error(`Unsupported event: ${eventTypeRaw ?? "(missing)"}`)
	}

	const data = asRecord(root.data) ?? root
	const invoiceNumber = pickString(
		data.invoice_number,
		data.invoiceNumber,
		data.number,
		root.invoice_number,
		root.invoiceNumber
	)
	if (!invoiceNumber) throw new Error("Missing invoice_number")

	const enp = asRecord(data.enp)
	const enpId = pickString(data.enp_id, data.enpId, enp?.id, data.customer_external_id)
	const enpEmail = pickString(data.enp_email, data.enpEmail, enp?.email, data.customer_email)
	if (!enpId && !enpEmail) throw new Error("Missing enp_id or enp_email")

	const subtotalPhp = pickMoney(data.subtotal_php, data.subtotalPhp, data.subtotal) ?? 0
	const vatPhp = pickMoney(data.vat_php, data.vatPhp, data.vat) ?? 0
	const totalPhp =
		pickMoney(data.total_php, data.totalPhp, data.total, data.amount_due_php) ??
		Math.round((subtotalPhp + vatPhp) * 100) / 100

	return {
		eventId,
		eventType: eventTypeRaw,
		invoiceNumber,
		enpId,
		enpEmail,
		status: parseStatus(data.status),
		periodStart: pickDate(data.period_start, data.periodStart, data.period_from),
		periodEnd: pickDate(data.period_end, data.periodEnd, data.period_to),
		dueAt: pickDate(data.due_at, data.dueAt, data.due_date),
		issuedAt: pickDate(data.issued_at, data.issuedAt, root.created_at, root.createdAt),
		subtotalPhp,
		vatPhp,
		totalPhp,
		currency: pickString(data.currency) ?? "PHP",
		payUrl: pickString(data.pay_url, data.payUrl, data.payment_url, data.pay_link),
		qrCodeUrl: pickString(data.qr_code_url, data.qrCodeUrl, data.qr_url, data.qrCode),
		publicUrl: pickString(data.public_url, data.publicUrl, data.invoice_url, data.page_url),
		lines: parseLines(data.lines ?? data.line_items),
		raw: root,
	}
}
