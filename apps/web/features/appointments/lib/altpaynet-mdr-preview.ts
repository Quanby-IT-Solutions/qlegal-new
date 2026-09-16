/**
 * Client-side AltPayNet MDR preview (mirrors backend `altpaynet-mdr.ts` defaults).
 * Used so quote review can update Online payment facility as the TLPE brand changes
 * without waiting for checkout recreate.
 */

export type AltPayNetMdrPreview =
	| { kind: "flat"; amountPhp: number; label: string }
	| { kind: "percent"; bps: number; label: string }

/** Defaults match backend env: MEETING_QRPH_MDR_FLAT_PHP / MEETING_PESONET_MDR_FLAT_PHP. */
const QRPH_MDR_FLAT_PHP = 15
const PESONET_MDR_FLAT_PHP = 120

function normalizeBrandLabel(value: string | null | undefined): string {
	return (value ?? "").trim().toLowerCase()
}

function isCardBrand(normalized: string): boolean {
	return (
		normalized.includes("visa") ||
		normalized.includes("master") ||
		normalized.includes("amex") ||
		normalized.includes("diners") ||
		normalized.includes("discover") ||
		normalized.includes("jcb") ||
		normalized.includes("union pay") ||
		normalized.includes("unionpay") ||
		(normalized.includes("card") &&
			!normalized.includes("gcash") &&
			!normalized.includes("maya") &&
			!normalized.includes("grab"))
	)
}

export function resolveAltPayNetMdrPreview(
	paymentBrandLabel?: string | null
): AltPayNetMdrPreview {
	const normalized = normalizeBrandLabel(paymentBrandLabel)

	if (normalized.includes("pesonet")) {
		return { kind: "flat", amountPhp: PESONET_MDR_FLAT_PHP, label: "PESONET" }
	}

	if (
		normalized.includes("qr ph") ||
		normalized.includes("qrph") ||
		normalized.includes("instapay") ||
		(normalized.includes("qr") && !normalized.includes("gcash"))
	) {
		return { kind: "flat", amountPhp: QRPH_MDR_FLAT_PHP, label: "QR Ph" }
	}

	if (normalized.includes("mlhuillier") || normalized.includes("ml huillier")) {
		return { kind: "percent", bps: 225, label: "ML Huillier" }
	}

	if (normalized.includes("gcash")) {
		return { kind: "percent", bps: 225, label: "GCash" }
	}

	if (normalized.includes("grab")) {
		return { kind: "percent", bps: 225, label: "GrabPay" }
	}

	if (normalized.includes("maya") || normalized.includes("paymaya")) {
		return { kind: "percent", bps: 190, label: "Maya" }
	}

	if (normalized.includes("palawan")) {
		return { kind: "percent", bps: 190, label: "PalawanPay" }
	}

	if (isCardBrand(normalized)) {
		return { kind: "percent", bps: 300, label: "Card" }
	}

	return { kind: "percent", bps: 300, label: "Card" }
}

export function formatAltPayNetMdrPreviewHint(paymentBrandLabel?: string | null): string {
	const mdr = resolveAltPayNetMdrPreview(paymentBrandLabel)
	if (mdr.kind === "flat") {
		if (mdr.label === "QR Ph") {
			return `${mdr.label} · ₱${mdr.amountPhp}`
		}
		return `${mdr.label} · ₱${mdr.amountPhp} flat`
	}
	const percent = mdr.bps / 100
	const formatted = `${percent.toFixed(2).replace(/\.?0+$/, "")}%`
	return `${mdr.label} · ${formatted}`
}

export function computeAltPayNetProcessingFeePreviewPhp(
	amountBeforeProcessingPhp: number,
	paymentBrandLabel?: string | null
): number {
	const mdr = resolveAltPayNetMdrPreview(paymentBrandLabel)
	if (mdr.kind === "flat") return mdr.amountPhp
	if (amountBeforeProcessingPhp <= 0 || mdr.bps <= 0) return 0
	return Math.round((amountBeforeProcessingPhp * mdr.bps) / 10_000)
}
