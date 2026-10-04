import { z } from "zod"

/** Common Philippine practice areas offered as one-tap choices; ENPs may also add their own. */
export const LEGAL_SPECIALIZATION_PRESETS = [
	"Civil Law",
	"Criminal Law",
	"Corporate Law",
	"Commercial Law",
	"Family Law",
	"Labor Law",
	"Property & Real Estate Law",
	"Tax Law",
	"Immigration Law",
	"Intellectual Property Law",
	"Administrative Law",
	"Banking & Finance Law",
	"Environmental Law",
	"Estate & Succession Law",
	"Election Law",
	"Cyber & Data Privacy Law",
] as const

export const LEGAL_SPECIALIZATIONS_MAX = 15
export const LEGAL_SPECIALIZATION_MAX_LENGTH = 80

export const LegalSpecializationsSchema = z
	.array(z.string().trim().min(1).max(LEGAL_SPECIALIZATION_MAX_LENGTH))
	.max(LEGAL_SPECIALIZATIONS_MAX, `Choose up to ${LEGAL_SPECIALIZATIONS_MAX} specializations`)

/** Trim, drop blanks, and de-duplicate case-insensitively while keeping first spelling. */
export function normalizeLegalSpecializations(values: readonly string[]): string[] {
	const seen = new Set<string>()
	const out: string[] = []
	for (const raw of values) {
		const value = raw.trim().replace(/\s+/g, " ")
		if (!value) continue
		const key = value.toLowerCase()
		if (seen.has(key)) continue
		seen.add(key)
		out.push(value)
	}
	return out
}
