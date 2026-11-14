import { extractIdNumberFromOcr } from "@/services/hyperverge/hyperverge-kyc-ocr"

/**
 * The ID number in a stored `ocr_json`. Reads the module fields and merged fields HyperVerge
 * writes, and a flat object. Pure and offline: it never calls HyperVerge and never logs.
 */
export function readIdNumberFromOcrJson(ocrJson: unknown): string | null {
	if (!ocrJson || typeof ocrJson !== "object" || Array.isArray(ocrJson)) return null
	const record = ocrJson as Record<string, unknown>
	const flat: Record<string, unknown> = {}
	if (Array.isArray(record.modules)) {
		for (const mod of record.modules) {
			if (!mod || typeof mod !== "object" || Array.isArray(mod)) continue
			const fields = (mod as Record<string, unknown>).fieldsExtracted
			if (!fields || typeof fields !== "object" || Array.isArray(fields)) continue
			for (const [key, value] of Object.entries(fields as Record<string, unknown>)) {
				if (!(key in flat)) flat[key] = value
			}
		}
	}
	const merged = record.mergedFields
	if (merged && typeof merged === "object" && !Array.isArray(merged)) {
		Object.assign(flat, merged)
	}
	return (
		(Object.keys(flat).length > 0 ? extractIdNumberFromOcr(flat) : null) ??
		extractIdNumberFromOcr(record)
	)
}
