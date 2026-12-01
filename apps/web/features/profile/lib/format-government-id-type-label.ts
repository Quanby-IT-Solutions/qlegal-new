/**
 * Human-readable government ID label for profile UI.
 * Mirrors backend `formatGovernmentIdTypeLabel` so cached/stale codes like `phl_dl` still display cleanly.
 */

export type FormatGovernmentIdTypeOptions = {
	/** Passport issuing country from OCR; non-PH forces "Foreign Passport". */
	country?: string | null
}

/** HyperVerge Philippine document-type codes → display labels. */
const HYPERVERGE_ID_CODE_LABELS: Readonly<Record<string, string>> = {
	dl: "LTO Driver's License",
	passport: "Philippine Passport",
	postalid: "Philippine Postal ID",
	sss: "Philippine SSS ID",
	umid: "Unified Multi-purpose ID (UMID)",
	voterid: "Voter's ID",
	ibp: "Integrated Bar of the Philippines ID",
	nbi: "NBI Clearance",
	philhealth: "PhilHealth ID",
	sys: "Philippine National ID",
	philid: "Philippine National ID",
	philsys: "Philippine National ID",
}

const HYPERVERGE_SHORT_CODES = new Set([
	"acr",
	"dl1",
	"ephil",
	"passport1",
	"pid",
	"psa",
	"taxid",
	"unified",
])

const PH_COUNTRY_TOKENS = new Set([
	"ph",
	"phl",
	"phil",
	"philippines",
	"philipines",
	"pilipinas",
	"filipino",
	"filipina",
	"republic of the philippines",
])

function humanizeSnakeOrKebab(raw: string): string {
	return raw
		.split(/[_\s-]+/)
		.filter(Boolean)
		.map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
		.join(" ")
}

function idTypeTokens(normalized: string): string[] {
	return normalized
		.toLowerCase()
		.split(/[_\s/-]+/)
		.filter(Boolean)
}

function isPhilippineCountryCode(country: string | null | undefined): boolean {
	const trimmed = country?.trim().toLowerCase()
	if (!trimmed) return false
	if (PH_COUNTRY_TOKENS.has(trimmed)) return true
	const compact = trimmed.replace(/[^a-z]/g, "")
	if (PH_COUNTRY_TOKENS.has(compact)) return true
	return (
		trimmed.includes("philippines") ||
		trimmed.includes("pilipinas") ||
		compact === "ph" ||
		compact === "phl"
	)
}

function resolvePassportLabel(
	rawNormalized: string,
	country?: string | null
): "Philippine Passport" | "Foreign Passport" {
	if (rawNormalized.includes("foreign")) return "Foreign Passport"
	if (
		rawNormalized.includes("philippine") ||
		rawNormalized.includes("philippines") ||
		rawNormalized === "phl_passport" ||
		rawNormalized === "ph_passport" ||
		rawNormalized.startsWith("phl_passport") ||
		rawNormalized.startsWith("ph_passport")
	) {
		return "Philippine Passport"
	}

	const countryTrimmed = country?.trim() ?? ""
	if (countryTrimmed && !isPhilippineCountryCode(countryTrimmed)) {
		return "Foreign Passport"
	}

	return "Philippine Passport"
}

function labelFromHypervergeCode(
	normalized: string,
	tokens: string[],
	options?: FormatGovernmentIdTypeOptions
): string | null {
	const withoutCountryPrefix = normalized.replace(/^(phl|ph)[_-]/, "")
	const candidates = [
		withoutCountryPrefix,
		tokens[tokens.length - 1] ?? "",
		normalized,
		...tokens,
	].filter(Boolean)

	for (const code of candidates) {
		if (code === "passport" || code === "passport1") {
			return resolvePassportLabel(normalized.includes("passport") ? normalized : code, options?.country)
		}
		const mapped = HYPERVERGE_ID_CODE_LABELS[code]
		if (mapped) return mapped
	}

	for (const code of candidates) {
		if (HYPERVERGE_SHORT_CODES.has(code)) {
			if (code === "passport1") {
				return resolvePassportLabel("passport", options?.country)
			}
			return humanizeSnakeOrKebab(code)
		}
	}

	return null
}

export function formatGovernmentIdTypeLabel(
	raw: string | null | undefined,
	options?: FormatGovernmentIdTypeOptions
): string | null {
	const trimmed = raw?.trim()
	if (!trimmed) return null

	const normalized = trimmed.toLowerCase()
	const tokens = idTypeTokens(normalized)

	if (normalized.includes("passport")) {
		return resolvePassportLabel(normalized, options?.country)
	}

	const fromCode = labelFromHypervergeCode(normalized, tokens, options)
	if (fromCode) return fromCode

	if (normalized.includes("driver") || normalized.includes("licen")) {
		return "LTO Driver's License"
	}
	if (
		normalized.includes("national id") ||
		normalized.includes("philid") ||
		normalized.includes("philsys") ||
		tokens.includes("national")
	) {
		return "Philippine National ID"
	}
	if (normalized.includes("umid") || normalized.includes("unified multi")) {
		return "Unified Multi-purpose ID (UMID)"
	}
	if (normalized.includes("sss")) return "Philippine SSS ID"
	if (normalized.includes("prc")) return "PRC ID"
	if (normalized.includes("postal")) return "Philippine Postal ID"
	if (normalized.includes("philhealth")) return "PhilHealth ID"
	if (normalized.includes("nbi")) return "NBI Clearance"
	if (normalized.includes("ibp") || normalized.includes("integrated bar")) {
		return "Integrated Bar of the Philippines ID"
	}
	if (normalized.includes("voter")) return "Voter's ID"

	if (/[_-]/.test(trimmed)) {
		return humanizeSnakeOrKebab(trimmed)
	}

	return trimmed
}
