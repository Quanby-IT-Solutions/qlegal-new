import { createHash } from "node:crypto"

import type {
	EsnappedCreateInvoiceRequest,
	EsnappedInvoiceAddress,
	EsnappedInvoiceCustomer,
	EsnappedInvoiceItem,
} from "./esnapped-invoices"

/** e-Snapped `merchantReference` max length. */
export const ESNAPPED_MERCHANT_REFERENCE_MAX = 20
const PRODUCT_NAME_MAX = 255
const NOTES_MAX = 2000
const NAME_MAX = 100

/**
 * `{companyCode}{17 hex of intent id}` — exactly 20 chars for a 3-char Billeroo code.
 * e-Snapped only accepts alphanumeric merchant references (no separators).
 * Carries the ENP/firm company code (until AltPayNet confirms a dedicated field) and stays
 * unique per invoice so the redeem webhook / status poll can match it back to the intent.
 */
export function esnappedMerchantReference(companyCode: string, paymentIntentId: string): string {
	const code = companyCode.trim().toUpperCase()
	if (!/^[0-9A-Z]{3}$/.test(code)) {
		throw new Error(`Invalid Billeroo company code for e-Snapped reference: ${companyCode}`)
	}
	const hex = paymentIntentId.replace(/[^a-fA-F0-9]/g, "").toUpperCase()
	if (hex.length < 17) throw new Error("paymentIntentId must be a UUID for e-Snapped reference")
	return `${code}${hex.slice(0, ESNAPPED_MERCHANT_REFERENCE_MAX - code.length)}`
}

/** Company code prefix from a merchant reference built by {@link esnappedMerchantReference}. */
export function companyCodeFromEsnappedMerchantReference(reference: string): string | null {
	const m = /^([0-9A-Z]{3})[0-9A-F]{17}$/.exec(reference.trim().toUpperCase())
	return m ? m[1]! : null
}

export type EsnappedQuoteDocumentLine = {
	/** Document display name / type. */
	name: string
	/** Notarial act label (e.g. "Jurat"), optional. */
	act?: string | null
	/** Whole PHP, eDST already included. */
	feePhp: number
}

export type EsnappedQuoteFeeBreakdown = {
	qreditsConsumed: number
	qreditsFeePhp: number
	processingFeePhp: number
	vatPhp: number
	/** Outstanding client cancellation-fee debts collected with this quote. */
	outstandingCancellationFeesPhp?: number
}

function clip(value: string, max: number): string {
	const t = value.trim()
	return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

function wholePhp(value: number): number {
	return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
}

/**
 * e-Snapped resolves-or-creates a product per `referenceId`, so each distinct line name gets its
 * own stable reference (`QL-` + 12 hex of its SHA-256) instead of sharing one product record.
 */
export function esnappedProductReferenceId(productName: string): string {
	const digest = createHash("sha256").update(productName.trim().toLowerCase(), "utf8").digest("hex")
	return `QL-${digest.slice(0, 12).toUpperCase()}`
}

/** One line per document plus platform lines; ₱0 lines dropped (e-Snapped needs unitPrice > 0). */
export function buildEsnappedQuoteItems(
	documents: EsnappedQuoteDocumentLine[],
	fees: EsnappedQuoteFeeBreakdown
): EsnappedInvoiceItem[] {
	const items: EsnappedInvoiceItem[] = []
	for (const doc of documents) {
		const fee = wholePhp(doc.feePhp)
		if (fee <= 0) continue
		const label = [doc.name.trim() || "Notarial service", doc.act?.trim()]
			.filter(Boolean)
			.join(" – ")
		const productName = clip(`Notarial fee: ${label}`, PRODUCT_NAME_MAX)
		items.push({
			productName,
			referenceId: esnappedProductReferenceId(productName),
			quantity: 1,
			unitPrice: fee,
		})
	}
	const platform: Array<[string, number]> = [
		[`Qredits (${wholePhp(fees.qreditsConsumed)})`, wholePhp(fees.qreditsFeePhp)],
		["Payment processing fee", wholePhp(fees.processingFeePhp)],
		["VAT", wholePhp(fees.vatPhp)],
		["Outstanding cancellation fees", wholePhp(fees.outstandingCancellationFeesPhp ?? 0)],
	]
	for (const [productName, unitPrice] of platform) {
		if (unitPrice > 0) {
			items.push({
				productName,
				referenceId: esnappedProductReferenceId(productName),
				quantity: 1,
				unitPrice,
			})
		}
	}
	return items
}

/**
 * e-Snapped rejects non-positive unit prices, so wallet credit is taken off the lines in order
 * (notarial fees first). Lines reduced to ₱0 are dropped; the credit is stated in the notes.
 */
export function applyEsnappedCreditToItems(
	items: EsnappedInvoiceItem[],
	creditPhp: number
): EsnappedInvoiceItem[] {
	let remaining = wholePhp(creditPhp)
	const out: EsnappedInvoiceItem[] = []
	for (const item of items) {
		const lineTotal = item.quantity * item.unitPrice
		if (remaining <= 0 || lineTotal <= 0) {
			out.push(item)
			continue
		}
		const take = Math.min(remaining, lineTotal)
		remaining -= take
		const left = lineTotal - take
		if (left > 0) out.push({ ...item, quantity: 1, unitPrice: left })
	}
	return out
}

export function sumEsnappedItems(items: EsnappedInvoiceItem[]): number {
	return items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0)
}

/** Split a display name into e-Snapped first/last (both required, max 100). */
export function splitEsnappedName(name: string): { firstName: string; lastName: string } {
	const t = name.trim().replace(/\s+/g, " ")
	if (!t) return { firstName: "Client", lastName: "QLegal" }
	const i = t.lastIndexOf(" ")
	if (i < 0) return { firstName: clip(t, NAME_MAX), lastName: clip(t, NAME_MAX) }
	return { firstName: clip(t.slice(0, i), NAME_MAX), lastName: clip(t.slice(i + 1), NAME_MAX) }
}

export function buildEsnappedCustomer(input: {
	email: string
	firstName?: string | null
	lastName?: string | null
	displayName?: string | null
	phoneE164?: string | null
}): EsnappedInvoiceCustomer {
	const email = input.email.trim()
	if (!email) throw new Error("Client email is required for an e-Snapped invoice")
	const first = input.firstName?.trim()
	const last = input.lastName?.trim()
	const names =
		first && last
			? { firstName: clip(first, NAME_MAX), lastName: clip(last, NAME_MAX) }
			: splitEsnappedName(input.displayName ?? [first, last].filter(Boolean).join(" "))
	const mobile = input.phoneE164?.trim()
	return {
		type: "B2C",
		...names,
		email,
		...(mobile && mobile.length <= 20 ? { mobile } : {}),
	}
}

const BILLING_FALLBACK_LINE = "Philippines"

/**
 * e-Snapped rejects invoices (422, no field detail) unless billing has both address1 and
 * address2, although the docs mark billing optional; missing lines fall back to "Philippines".
 */
export function buildEsnappedBilling(input: {
	street?: string | null
	barangay?: string | null
	cityProvince?: string | null
}): EsnappedInvoiceAddress {
	const street = input.street?.trim()
	const locality = [input.barangay, input.cityProvince]
		.map(p => p?.trim())
		.filter((p): p is string => Boolean(p))
	const address1 = street || locality.shift() || BILLING_FALLBACK_LINE
	const address2 = locality.join(", ") || BILLING_FALLBACK_LINE
	return { address1: clip(address1, 255), address2: clip(address2, 255), countryCode: "PH" }
}

export function buildEsnappedNotes(input: {
	issuerName: string
	companyCode: string
	isFirm: boolean
	enpName?: string | null
	commissionNo?: string | null
	rollNo?: string | null
	tin?: string | null
	/** ENP BIR VAT status; null/undefined omits the line. */
	vatRegistered?: boolean | null
	context: string
	/** Wallet credit already deducted from the line items. */
	walletCreditPhp?: number
}): string {
	const credit = wholePhp(input.walletCreditPhp ?? 0)
	const lines = [
		`${input.context} — issued on behalf of ${input.issuerName} (${input.isFirm ? "firm" : "ENP"} code ${input.companyCode}).`,
		input.isFirm && input.enpName ? `Notary: ${input.enpName}` : null,
		input.commissionNo ? `Commission No.: ${input.commissionNo}` : null,
		input.rollNo ? `Roll No.: ${input.rollNo}` : null,
		input.tin ? `TIN: ${input.tin}` : null,
		typeof input.vatRegistered === "boolean"
			? input.vatRegistered
				? "VAT-registered"
				: "Non-VAT"
			: null,
		credit > 0
			? `QLegal Wallet credit applied: ₱${credit.toLocaleString("en-PH")} (already deducted from the amounts above).`
			: null,
		"Pay this invoice to confirm your QLegal booking.",
	]
	return clip(lines.filter(Boolean).join("\n"), NOTES_MAX)
}

/** YYYY-MM-DD in Asia/Manila, at least tomorrow (e-Snapped requires a future due date). */
export function esnappedDueDate(dueDays: number, now: Date = new Date()): string {
	const days = Math.max(1, Math.floor(dueDays))
	const manila = new Date(now.getTime() + 8 * 60 * 60 * 1000)
	manila.setUTCDate(manila.getUTCDate() + days)
	return manila.toISOString().slice(0, 10)
}

export function buildEsnappedInvoiceRequest(input: {
	merchantReference: string
	customer: EsnappedInvoiceCustomer
	billing: EsnappedInvoiceAddress
	items: EsnappedInvoiceItem[]
	dueDate: string
	notes?: string
}): EsnappedCreateInvoiceRequest {
	if (input.merchantReference.length > ESNAPPED_MERCHANT_REFERENCE_MAX) {
		throw new Error("e-Snapped merchantReference exceeds 20 characters")
	}
	if (input.items.length === 0) throw new Error("e-Snapped invoice needs at least one line item")
	return {
		merchantReference: input.merchantReference,
		customer: input.customer,
		billing: input.billing,
		items: input.items,
		currency: "PHP",
		dueDate: input.dueDate,
		...(input.notes ? { notes: input.notes } : {}),
	}
}
