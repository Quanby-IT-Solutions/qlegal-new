import { z } from "zod"

export const EnpVatRegistrationTypeSchema = z.enum(["vat", "non_vat"])

export type EnpVatRegistrationType = z.infer<typeof EnpVatRegistrationTypeSchema>

/**
 * Format a BIR TIN as `123-456-789` (9 digits) or `123-456-789-000` (12 digits).
 * Returns null when the input does not contain exactly 9 or 12 digits.
 */
export function formatEnpTin(raw: string): string | null {
	const digits = raw.replace(/[\s-]/g, "")
	if (!/^\d+$/.test(digits) || (digits.length !== 9 && digits.length !== 12)) return null
	return digits.match(/\d{3}/g)!.join("-")
}

/** TIN input: 9 or 12 digits, dashes/spaces allowed; empty string clears it. */
export const EnpTinInputSchema = z
	.string()
	.max(32)
	.refine(v => v.trim() === "" || formatEnpTin(v) !== null, {
		message: "TIN must be 9 or 12 digits (e.g. 123-456-789-000)",
	})
