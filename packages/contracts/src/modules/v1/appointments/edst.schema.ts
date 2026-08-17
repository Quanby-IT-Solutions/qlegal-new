import { z } from "zod"

/** BIR documentary stamp fee included in the ENP charged / notarial fee. */
export const EDST_AMOUNT_PHP = 30
export const EDST_ATC_CODE = "DS114"
export const EDST_HEADER = "eDST PAID"
export const EDST_STAMP_TITLE = "DOCUMENTARY STAMP"
export const EDST_CERTIFICATE_FOOTER = "CERTIFICATE OF REGISTRATION (BIR eSTAMPS)"
export const EDST_COUNT_MIN = 0
export const EDST_COUNT_MAX = 10
/** Default stamps the ENP attaches when composing a quote. */
export const EDST_COUNT_DEFAULT = 1

export const EdstCountSchema = z.number().int().min(EDST_COUNT_MIN).max(EDST_COUNT_MAX)

export function normalizeEdstCount(value: unknown): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return 0
	const n = Math.floor(value)
	if (n < EDST_COUNT_MIN) return EDST_COUNT_MIN
	if (n > EDST_COUNT_MAX) return EDST_COUNT_MAX
	return n
}

export function edstInclusiveFeePhp(count: number): number {
	return normalizeEdstCount(count) * EDST_AMOUNT_PHP
}
