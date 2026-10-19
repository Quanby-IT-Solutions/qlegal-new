import { createHash } from "node:crypto"

import { BillerooHttpError, billerooRequest } from "./billeroo.client"

export const BILLEROO_REDEEM_OK_STATUS = "OK.00.00"

export type BillerooRedeemResult =
	| {
			ok: true
			statusCode: string
			statusDescription: string | null
			voucherReferences: string[]
			voucherAmount: number | null
	  }
	| {
			ok: false
			/** `ER.00.00` from Billeroo, or `HTTP_422` when the company code is rejected. */
			statusCode: string
			statusDescription: string | null
	  }

export type BillerooVoucherCount = {
	available: number
	redeemed: number
	cancelled: number
	total: number
}

type Envelope = { data?: Record<string, unknown> | null }

function toNumber(value: unknown): number | null {
	if (typeof value === "number") return Number.isFinite(value) ? value : null
	if (typeof value === "string" && value.trim()) {
		const n = Number(value)
		return Number.isFinite(n) ? n : null
	}
	return null
}

function toStringList(value: unknown): string[] {
	if (Array.isArray(value)) return value.map(String).filter(Boolean)
	if (typeof value === "string" && value.trim()) return [value.trim()]
	return []
}

function toText(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value.trim() : null
}

/** Redeem and Inquire share `data.{statusCode,statusDescription,voucherReference,voucherAmount}`. */
export function parseBillerooRedeemData(raw: unknown): BillerooRedeemResult {
	const data = ((raw as Envelope | null)?.data ?? {}) as Record<string, unknown>
	const statusCode = toText(data.statusCode) ?? "UNKNOWN"
	const statusDescription = toText(data.statusDescription)
	if (statusCode !== BILLEROO_REDEEM_OK_STATUS) {
		return { ok: false, statusCode, statusDescription }
	}
	return {
		ok: true,
		statusCode,
		statusDescription,
		voucherReferences: toStringList(data.voucherReference),
		voucherAmount: toNumber(data.voucherAmount),
	}
}

/**
 * Deterministic, alphanumeric redeem reference for one Qredit charge, so a retry after a
 * timeout can be checked with Inquire Redeem instead of redeeming twice.
 */
export function billerooRedeemReference(appointmentId: string, entryType: string): string {
	const hash = createHash("sha256").update(`${appointmentId}:${entryType}`).digest("hex")
	return `QL${hash.slice(0, 26).toUpperCase()}`
}

/**
 * PATCH /voucher/redeem. Billeroo reports insufficient vouchers as HTTP 200 with `ER.00.00`;
 * an unknown company is HTTP 422. Both come back as `{ ok: false }`; other errors throw.
 */
export async function billerooRedeemVouchers(input: {
	transactionReference: string
	companyCode: string
	voucherCount: number
}): Promise<BillerooRedeemResult> {
	try {
		const raw = await billerooRequest<unknown>("/voucher/redeem", {
			method: "PATCH",
			body: JSON.stringify({
				transactionReference: input.transactionReference,
				companyCode: input.companyCode,
				voucherCount: String(input.voucherCount),
			}),
		})
		return parseBillerooRedeemData(raw)
	} catch (e) {
		if (e instanceof BillerooHttpError && e.status === 422) {
			return { ok: false, statusCode: "HTTP_422", statusDescription: e.detail }
		}
		throw e
	}
}

const NO_REDEMPTION_DETAIL = /no redeemed vouchers found/i

/**
 * GET /voucher/inquire/{reference}. Returns null when Billeroo has no redemption for it,
 * which it reports as HTTP 500 "No redeemed vouchers found…" (404/422 also accepted).
 */
export async function billerooInquireRedeem(
	transactionReference: string
): Promise<BillerooRedeemResult | null> {
	try {
		const raw = await billerooRequest<unknown>(
			`/voucher/inquire/${encodeURIComponent(transactionReference)}`
		)
		return parseBillerooRedeemData(raw)
	} catch (e) {
		if (
			e instanceof BillerooHttpError &&
			(e.status === 404 || e.status === 422 || NO_REDEMPTION_DETAIL.test(e.detail))
		) {
			return null
		}
		throw e
	}
}

/** GET /voucher/count?companyCode= */
export async function billerooVoucherCount(companyCode: string): Promise<BillerooVoucherCount> {
	const raw = await billerooRequest<unknown>(
		`/voucher/count?companyCode=${encodeURIComponent(companyCode)}`
	)
	const data = ((raw as Envelope | null)?.data ?? {}) as Record<string, unknown>
	return {
		available: toNumber(data.available) ?? 0,
		redeemed: toNumber(data.redeemed) ?? 0,
		cancelled: toNumber(data.cancelled) ?? 0,
		total: toNumber(data.total) ?? 0,
	}
}
