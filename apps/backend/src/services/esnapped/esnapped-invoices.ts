import { esnappedRequest } from "./esnapped.client"

export type EsnappedInvoiceStatus =
	| "GENERATED"
	| "SENT"
	| "EMAIL_SENT"
	| "PAID"
	| "OVERDUE"
	| "CANCELLED"
	| (string & {})

export type EsnappedInvoiceCustomer = {
	type: "B2B" | "B2C"
	firstName: string
	lastName: string
	companyName?: string
	email: string
	mobile?: string
	tin?: string
}

export type EsnappedInvoiceAddress = {
	address1: string
	address2?: string
	countryCode: string
}

export type EsnappedInvoiceItem = {
	productName: string
	referenceId?: string
	quantity: number
	unitPrice: number
}

export type EsnappedCreateInvoiceRequest = {
	merchantReference: string
	customer: EsnappedInvoiceCustomer
	/** Required in practice (both address lines), despite the docs marking it optional. */
	billing: EsnappedInvoiceAddress
	items: EsnappedInvoiceItem[]
	currency: "PHP"
	dueDate: string
	notes?: string
}

export type EsnappedInvoice = {
	id: string
	referenceNo: string
	merchantReference?: string | null
	status: EsnappedInvoiceStatus
	currency: string
	subtotal?: number
	totalAmountDue: number
	dueDate: string
	createdAt?: string
	updatedAt?: string
}

export type EsnappedInvoiceStatusResponse = {
	id: string
	referenceNo: string
	status: EsnappedInvoiceStatus
	statusDescription?: string
	dueDate?: string
	paymentDate?: string | null
	updatedAt?: string
}

/** POST /api/v1/invoices — idempotent per key for 24h on e-Snapped. */
export function createEsnappedInvoice(
	body: EsnappedCreateInvoiceRequest,
	idempotencyKey: string
): Promise<EsnappedInvoice> {
	return esnappedRequest<EsnappedInvoice>("POST", "/api/v1/invoices", { body, idempotencyKey })
}

/**
 * POST /api/v1/invoices/{id}/send — emails the invoice (status becomes EMAIL_SENT). In the
 * OpenAPI spec but not yet on the developer portal; 409 when already sent or not sendable.
 */
export function sendEsnappedInvoice(invoiceId: string): Promise<EsnappedInvoice> {
	return esnappedRequest<EsnappedInvoice>(
		"POST",
		`/api/v1/invoices/${encodeURIComponent(invoiceId)}/send`
	)
}

type EsnappedInvoicePage = {
	data?: EsnappedInvoice[]
	hasNext?: boolean
}

/**
 * Newest-first scan of GET /api/v1/invoices for a merchantReference (the API has no filter).
 * Used to adopt an invoice whose create succeeded remotely but was not recorded locally.
 */
export async function findEsnappedInvoiceByMerchantReference(
	merchantReference: string,
	maxPages = 5
): Promise<EsnappedInvoice | null> {
	const wanted = merchantReference.trim().toUpperCase()
	for (let page = 0; page < maxPages; page++) {
		const res = await esnappedRequest<EsnappedInvoicePage>(
			"GET",
			`/api/v1/invoices?page=${page}&size=100&sortBy=createdDate&sortDir=desc`
		)
		const match = res.data?.find(i => i.merchantReference?.trim().toUpperCase() === wanted)
		if (match) return match
		if (!res.hasNext) break
	}
	return null
}

export function getEsnappedInvoiceStatus(
	invoiceId: string
): Promise<EsnappedInvoiceStatusResponse> {
	return esnappedRequest<EsnappedInvoiceStatusResponse>(
		"GET",
		`/api/v1/invoices/${encodeURIComponent(invoiceId)}/status`
	)
}
