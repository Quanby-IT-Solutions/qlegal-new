/**
 * Human-readable government ID label for profile UI.
 * Mirrors backend `formatGovernmentIdTypeLabel` so cached/stale codes like `phl_dl` still display cleanly.
 */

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

function labelFromHypervergeCode(normalized: string, tokens: string[]): string | null {
	const withoutCountryPrefix = normalized.replace(/^(phl|ph)[_-]/, "")
	const candidates = [
		withoutCountryPrefix,
		tokens[tokens.length - 1] ?? "",
		normalized,
		...tokens,
	].filter(Boolean)

	for (const code of candidates) {
		const mapped = HYPERVERGE_ID_CODE_LABELS[code]
		if (mapped) return mapped
	}

	for (const code of candidates) {
		if (HYPERVERGE_SHORT_CODES.has(code)) {
			return humanizeSnakeOrKebab(code)
		}
	}

	return null
}

export function formatGovernmentIdTypeLabel(raw: string | null | undefined): string | null {
	const trimmed = raw?.trim()
	if (!trimmed) return null

	const normalized = trimmed.toLowerCase()
	const tokens = idTypeTokens(normalized)

	const fromCode = labelFromHypervergeCode(normalized, tokens)
	if (fromCode) return fromCode

	if (normalized.includes("passport")) return "Philippine Passport"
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
