/**
 * Helpers for Billeroo ENP Qredit purchase field mapping.
 * Voucher fee aligns with TOKEN_PHP_PER_TOKEN (₱50).
 *
 * Billeroo requires company codes to be exactly 3 alphanumeric characters.
 */

import { createHash } from "node:crypto"

const BILLEROO_CODE_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
export const BILLEROO_COMPANY_CODE_LEN = 3 as const

/** Old Postman/test stub — never assign as a real ENP/firm code. */
const RESERVED_BILLEROO_COMPANY_CODES = new Set(["ABC"])

const MAX_BILLEROO_CODE_SALTS = 2048

/**
 * Deterministic sequence of 3-char Billeroo company codes for a seed (ENP user id or firm
 * sub-org id). Billeroo validates: "Company code must be 3 characters long".
 */
export function* billerooCompanyCodeCandidates(seed: string): Generator<string> {
	const base = seed.trim()
	if (!base) throw new Error("Billeroo company code seed is required")

	for (let salt = 0; salt < MAX_BILLEROO_CODE_SALTS; salt++) {
		const hash = createHash("sha256").update(`${base}:${salt}`).digest()
		let n = hash.readUInt32BE(0)
		let code = ""
		for (let i = 0; i < BILLEROO_COMPANY_CODE_LEN; i++) {
			code = BILLEROO_CODE_ALPHABET[n % 36]! + code
			n = Math.floor(n / 36)
		}
		if (!RESERVED_BILLEROO_COMPANY_CODES.has(code)) yield code
	}
}

export function billerooEnpCodeSeed(userId: string): string {
	return `enp:${userId}`
}

export function billerooFirmCodeSeed(firmSubOrgId: string): string {
	return `firm:${firmSubOrgId}`
}

function firstBillerooCodeCandidate(seed: string): string {
	for (const code of billerooCompanyCodeCandidates(seed)) return code
	throw new Error("Could not allocate a Billeroo company code")
}

/** Preferred Billeroo company code for an ENP (personal/solo path); may be taken. */
export function allocateBillerooCompanyCode(userId: string): string {
	return firstBillerooCodeCandidate(billerooEnpCodeSeed(userId))
}

/** Preferred Billeroo company code for a firm (firm-workspace path); may be taken. */
export function allocateBillerooFirmCompanyCode(firmSubOrgId: string): string {
	return firstBillerooCodeCandidate(billerooFirmCodeSeed(firmSubOrgId))
}

/**
 * Keep `current` when it is valid and free; otherwise the first free candidate for `seed`.
 * `isTaken` must check every owner (ENPs and firms) except the one being assigned, because
 * ENP and firm codes share one Billeroo company namespace.
 */
export async function pickBillerooCompanyCode(input: {
	seed: string
	current: string | null | undefined
	isTaken: (code: string) => Promise<boolean>
}): Promise<string> {
	const current = input.current?.trim().toUpperCase() || null
	if (current && isAllocatedEnpBillerooCompanyCode(current) && !(await input.isTaken(current))) {
		return current
	}
	for (const code of billerooCompanyCodeCandidates(input.seed)) {
		if (code === current) continue
		if (!(await input.isTaken(code))) return code
	}
	throw new Error("Could not allocate a free Billeroo company code")
}

/** True when code is a Billeroo-valid 3-char code and not the reserved test stub. */
export function isAllocatedEnpBillerooCompanyCode(code: string | null | undefined): boolean {
	const c = code?.trim().toUpperCase() ?? ""
	return /^[0-9A-Z]{3}$/.test(c) && !RESERVED_BILLEROO_COMPANY_CODES.has(c)
}

/** Firm codes use the same 3-char Billeroo rule. */
export function isAllocatedFirmBillerooCompanyCode(code: string | null | undefined): boolean {
	return isAllocatedEnpBillerooCompanyCode(code)
}

/** Firm-workspace buy uses the firm merchant when the ENP belongs to that firm. */
export function shouldUseFirmBillerooCompany(input: {
	activeContext: "personal" | "firm" | null | undefined
	activeSubOrgId: string | null | undefined
	enpFirmSubOrgId: string | null | undefined
	enpSubOrgId: string | null | undefined
}): boolean {
	if (input.activeContext !== "firm") return false
	const firmId = input.activeSubOrgId?.trim()
	if (!firmId) return false
	const firmMembership = input.enpFirmSubOrgId?.trim()
	if (firmMembership && firmMembership === firmId) return true
	const legacy = input.enpSubOrgId?.trim()
	return Boolean(legacy && legacy === firmId)
}

/** Billeroo contact prefers PH mobile style (09…); falls back to digits from E.164. */
export function billerooContactFromPhoneE164(phoneE164: string): string {
	const digits = phoneE164.replace(/\D/g, "")
	if (digits.startsWith("63") && digits.length >= 12) {
		return `0${digits.slice(2)}`
	}
	if (digits.length > 0) return digits
	return phoneE164.trim()
}

/**
 * Normalize free-form PH admin phone (09… / +63… / 917…) to E.164 (+63…).
 * Returns null when digits are too short to be a mobile number.
 */
export function normalizeBillerooPhoneE164(raw: string): string | null {
	const digits = raw.replace(/\D/g, "")
	if (!digits) return null
	let national = digits
	if (digits.startsWith("63") && digits.length >= 12) {
		national = digits.slice(2)
	} else if (digits.startsWith("0") && digits.length >= 11) {
		national = digits.slice(1)
	}
	if (national.length < 10) return null
	return `+63${national}`
}

/** Split `users.name` into first/last for Billeroo purchase-request fields. */
export function splitBillerooDisplayName(name: string): { firstName: string; lastName: string } {
	const t = name.trim()
	if (!t) return { firstName: "Admin", lastName: "User" }
	const i = t.indexOf(" ")
	if (i < 0) return { firstName: t, lastName: "User" }
	const last = t.slice(i + 1).trim()
	return { firstName: t.slice(0, i), lastName: last || "User" }
}

export function billerooEnpDisplayName(firstName: string, lastName: string): string {
	return `${firstName.trim()} ${lastName.trim()}`.trim() || "ENP"
}

/**
 * Merchant `reference` for POST /voucher/purchase-request.
 * Billeroo examples use short alphanumeric ids; raw UUID (with hyphens) appears to be
 * rewritten on their test API and can collide as TESTQBY… — keep our intent id as the
 * uniqueness source but send a compact alphanumeric form.
 */
export function billerooMerchantReferenceFromIntentId(paymentIntentId: string): string {
	const compact = paymentIntentId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()
	if (!compact) {
		throw new Error("paymentIntentId is required for Billeroo merchant reference")
	}
	return `QL${compact}`
}

/** True when this payment intent is waiting on Billeroo generate webhook for Qredit credit. */
export function intentUsesBillerooGenerateCredit(intent: {
	billerooInvoiceReference?: string | null
	metadata?: Record<string, unknown> | null
}): boolean {
	const col = intent.billerooInvoiceReference?.trim()
	if (col) return true
	const meta = intent.metadata
	if (meta && typeof meta.billerooInvoiceReference === "string") {
		return Boolean(meta.billerooInvoiceReference.trim())
	}
	return false
}
