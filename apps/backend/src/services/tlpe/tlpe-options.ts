import { env } from "@/config/env.config"

import { tlpeRequest } from "./tlpe.client"

export interface TlpePaymentOption {
	code: string
	value: string
	image?: string
}

const QRPH_HINTS = ["qrph", "qr", "instapay", "pesonet", "gcash", "maya", "grabpay"]

function normalizeOptionLabel(value: string): string {
	return value.trim().toLowerCase()
}

/** GET /options — payment brands available for checkout ([docs](https://developers.tlpe.io/get-payment-options/)). */
export async function fetchTlpePaymentOptions(): Promise<TlpePaymentOption[]> {
	const raw = await tlpeRequest<unknown>("/options", { method: "GET" })
	if (!Array.isArray(raw)) return []

	return raw
		.map(row => {
			if (!row || typeof row !== "object") return null
			const r = row as Record<string, unknown>
			const code = typeof r.code === "string" ? r.code.trim() : ""
			const value = typeof r.value === "string" ? r.value.trim() : ""
			if (!code) return null
			return {
				code,
				value: value || code,
				image: typeof r.image === "string" ? r.image : undefined,
			}
		})
		.filter((o): o is TlpePaymentOption => o !== null)
}

export function pickTlpePaymentOption(
	options: TlpePaymentOption[],
	preferredCode?: string
): TlpePaymentOption | null {
	if (!options.length) return null

	const explicit = preferredCode?.trim()
	if (explicit) {
		const match = options.find(o => o.code === explicit || normalizeOptionLabel(o.value) === explicit.toLowerCase())
		if (match) return match
	}

	for (const hint of QRPH_HINTS) {
		const match = options.find(o => normalizeOptionLabel(o.value).includes(hint))
		if (match) return match
	}

	return options[0] ?? null
}

export function tlpePreferredPaymentOptionCode(): string | undefined {
	return env.TLPE_PAYMENT_OPTION_CODE?.trim() || undefined
}
