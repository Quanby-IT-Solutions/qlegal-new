import { EsnappedApiError } from "./esnapped-errors"
import { authenticateEsnapped, esnappedRequest, type EsnappedCredentials } from "./esnapped.client"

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
	items?: Array<{
		productName?: string
		referenceId?: string | null
		quantity?: number
		unitPrice?: number
	}>
	/** Hosted pay page; only returned by POST /invoices/{id}/send. */
	paymentUrl?: string | null
}

export type EsnappedInvoiceStatusResponse = {
	id: string
	referenceNo: string
	status: EsnappedInvoiceStatus
	statusDescription?: string
	dueDate?: string
	paymentDate?: string | null
	/** Not in the published status schema. Present only if the API adds it. */
	paymentMethod?: string | null
	updatedAt?: string
}

export type EsnappedInvoiceAction = {
	id: string
	referenceNo: string
	merchantReference?: string | null
	status: EsnappedInvoiceStatus
}

export const ESNAPPED_CANCEL_REASONS = [
	"DUPLICATE_INVOICE",
	"INCORRECT_CUSTOMER_INFO",
	"INCORRECT_CHARGES",
	"ORDER_CANCELED",
	"SERVICE_NOT_REQUIRED",
	"OTHER",
] as const

export type EsnappedCancelReason = (typeof ESNAPPED_CANCEL_REASONS)[number]

const ESNAPPED_PAYMENT_HOST = "e-snapped.com"

/** Accepts only https links on e-snapped.com (or a subdomain); anything else becomes null. */
export function safeEsnappedPaymentUrl(value: unknown): string | null {
	if (typeof value !== "string" || !value.trim()) return null
	let url: URL
	try {
		url = new URL(value.trim())
	} catch {
		return null
	}
	const host = url.hostname.toLowerCase()
	const allowedHost = host === ESNAPPED_PAYMENT_HOST || host.endsWith(`.${ESNAPPED_PAYMENT_HOST}`)
	return url.protocol === "https:" && allowedHost ? url.toString() : null
}

/** POST /api/v1/invoices — idempotent per key for 24h on e-Snapped. */
export function createEsnappedInvoice(
	creds: EsnappedCredentials,
	body: EsnappedCreateInvoiceRequest,
	idempotencyKey: string
): Promise<EsnappedInvoice> {
	return esnappedRequest<EsnappedInvoice>(creds, "POST", "/api/v1/invoices", {
		body,
		idempotencyKey,
	})
}

/**
 * POST /api/v1/invoices/{id}/send — emails the invoice (status becomes EMAIL_SENT).
 * GENERATED and EMAIL_SENT are sendable (a second call resends). Any other status is 409.
 */
export function sendEsnappedInvoice(
	creds: EsnappedCredentials,
	invoiceId: string
): Promise<EsnappedInvoice> {
	return esnappedRequest<EsnappedInvoice>(
		creds,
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
	creds: EsnappedCredentials,
	merchantReference: string,
	maxPages = 5
): Promise<EsnappedInvoice | null> {
	const wanted = merchantReference.trim().toUpperCase()
	for (let page = 0; page < maxPages; page++) {
		const res = await esnappedRequest<EsnappedInvoicePage>(
			creds,
			"GET",
			`/api/v1/invoices?page=${page}&size=100&sortBy=createdDate&sortDir=desc`
		)
		const match = res.data?.find(i => i.merchantReference?.trim().toUpperCase() === wanted)
		if (match) return match
		if (!res.hasNext) break
	}
	return null
}

/** GET /api/v1/invoices/{id}. Another merchant's id is 404. */
export function getEsnappedInvoice(
	creds: EsnappedCredentials,
	invoiceId: string
): Promise<EsnappedInvoice> {
	return esnappedRequest<EsnappedInvoice>(
		creds,
		"GET",
		`/api/v1/invoices/${encodeURIComponent(invoiceId)}`
	)
}

/**
 * PATCH /api/v1/invoices/{id}/cancel. `otherReason` is required when reason is OTHER.
 * Invalid state transitions return 422.
 */
export function cancelEsnappedInvoice(
	creds: EsnappedCredentials,
	invoiceId: string,
	body: { reason: EsnappedCancelReason; otherReason?: string }
): Promise<EsnappedInvoiceAction> {
	return esnappedRequest<EsnappedInvoiceAction>(
		creds,
		"PATCH",
		`/api/v1/invoices/${encodeURIComponent(invoiceId)}/cancel`,
		{ body }
	)
}

/**
 * PATCH /api/v1/invoices/{id}/paid. Records a manual payment.
 * `paymentMethod` is sent here; the status endpoint documents `paymentDate` only.
 */
export function markEsnappedInvoicePaid(
	creds: EsnappedCredentials,
	invoiceId: string,
	body: { paymentMethod: string; paymentDate: string }
): Promise<EsnappedInvoiceAction> {
	return esnappedRequest<EsnappedInvoiceAction>(
		creds,
		"PATCH",
		`/api/v1/invoices/${encodeURIComponent(invoiceId)}/paid`,
		{ body }
	)
}

export function getEsnappedInvoiceStatus(
	creds: EsnappedCredentials,
	invoiceId: string
): Promise<EsnappedInvoiceStatusResponse> {
	return esnappedRequest<EsnappedInvoiceStatusResponse>(
		creds,
		"GET",
		`/api/v1/invoices/${encodeURIComponent(invoiceId)}/status`
	)
}

/**
 * Proves a merchant login + HMAC secret: auth (password) then one signed read (secret).
 * Throws {@link EsnappedCredentialsCheckError} naming the step that was rejected.
 */
export async function verifyEsnappedCredentials(creds: EsnappedCredentials): Promise<void> {
	try {
		await authenticateEsnapped(creds)
	} catch (e) {
		throw EsnappedCredentialsCheckError.wrap("login", e)
	}
	try {
		await signedProbe(creds)
	} catch (e) {
		throw EsnappedCredentialsCheckError.wrap("signature", e)
	}
}

export class EsnappedCredentialsCheckError extends Error {
	constructor(
		readonly stage: "login" | "signature",
		readonly rejected: boolean,
		readonly cause: unknown
	) {
		super(cause instanceof Error ? cause.message : String(cause))
		this.name = "EsnappedCredentialsCheckError"
	}

	static wrap(stage: "login" | "signature", e: unknown): EsnappedCredentialsCheckError {
		const rejected = e instanceof EsnappedApiError && e.credentialsRejected
		return new EsnappedCredentialsCheckError(stage, rejected, e)
	}
}

function signedProbe(creds: EsnappedCredentials): Promise<EsnappedInvoicePage> {
	return esnappedRequest<EsnappedInvoicePage>(
		creds,
		"GET",
		"/api/v1/invoices?page=0&size=1&sortBy=createdDate&sortDir=desc"
	)
}
