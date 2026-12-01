import { findIdTypeInNode, isGenericHypervergeValidationModuleName } from "./hyperverge-kyc-ocr"

export type GovernmentIdExpiryKind = "dated" | "none" | "unknown"

export type FormatGovernmentIdTypeOptions = {
	/**
	 * Passport issuing country from OCR (`countryCode` / `countryId` / nationality).
	 * Non-PH values force "Foreign Passport" instead of "Philippine Passport".
	 */
	country?: string | null
}

/** HyperVerge Philippine document-type codes → display labels. */
const HYPERVERGE_ID_CODE_LABELS: Readonly<Record<string, string>> = {
	dl: "LTO Driver's License",
	/** Resolved via {@link resolvePassportLabel} so foreign OCR countries are not mislabeled. */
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

/** Codes HyperVerge lists without a longer display name — light humanize only. */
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

/** Tokenize HyperVerge codes (`phl_dl`) and free-text labels for matching. */
function idTypeTokens(normalized: string): string[] {
	return normalized
		.toLowerCase()
		.split(/[_\s/-]+/)
		.filter(Boolean)
}

export function isPhilippineCountryCode(country: string | null | undefined): boolean {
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

export function isForeignPassportLabel(typeLabel: string | null | undefined): boolean {
	const normalized = typeLabel?.trim().toLowerCase() ?? ""
	return normalized.includes("foreign") && normalized.includes("passport")
}

/**
 * Resolve passport display label. Bare `passport` defaults to Philippine (HyperVerge PH
 * product) unless OCR country is explicitly non-PH.
 */
export function resolvePassportLabel(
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

/**
 * Resolve HyperVerge vendor code (with optional `phl_` / `ph_` prefix) to a display label.
 */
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

/**
 * Human-readable government ID label from HyperVerge KYC `documentType` metadata.
 * Accepts free-text names and vendor codes such as `phl_dl` / `dl`.
 */
export function formatGovernmentIdTypeLabel(
	raw: string | null | undefined,
	options?: FormatGovernmentIdTypeOptions
): string | null {
	const trimmed = raw?.trim()
	if (!trimmed || isGenericHypervergeValidationModuleName(trimmed)) return null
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

const ISSUING_AUTHORITY_BY_LABEL: Readonly<Record<string, string>> = {
	"LTO Driver's License": "LTO",
	"Philippine Passport": "DFA",
	"Philippine National ID": "PSA",
	"Philippine SSS ID": "SSS",
	"Unified Multi-purpose ID (UMID)": "SSS / GSIS",
	"Voter's ID": "COMELEC",
	"Integrated Bar of the Philippines ID": "IBP",
	"NBI Clearance": "NBI",
	"PhilHealth ID": "PhilHealth",
	"Philippine Postal ID": "PHLPost",
	"PRC ID": "PRC",
}

/** Issuing agency for a government ID label (HyperVerge rarely returns place of issue for PH IDs). */
export function governmentIdIssuingAuthority(typeLabel: string | null | undefined): string | null {
	if (isForeignPassportLabel(typeLabel)) return null
	const label = formatGovernmentIdTypeLabel(typeLabel)
	if (!label || isForeignPassportLabel(label)) return null
	return ISSUING_AUTHORITY_BY_LABEL[label] ?? null
}

/** True when this ID type commonly has no expiration (e.g. older PhilSys cards). */
export function isGovernmentIdTypeWithoutExpiry(typeLabel: string | null | undefined): boolean {
	if (!typeLabel?.trim()) return false
	const normalized = typeLabel.toLowerCase()
	return (
		normalized.includes("national id") ||
		normalized.includes("philid") ||
		normalized.includes("philsys") ||
		normalized === "sys"
	)
}

/**
 * Derive how government ID expiry applies after OCR.
 * Prefer `dated` whenever OCR returns a date, even for PhilSys.
 */
export function deriveGovernmentIdExpiryKind(input: {
	expiryYmd: string | null
	typeLabel: string | null
}): GovernmentIdExpiryKind {
	if (input.expiryYmd) return "dated"
	if (isGovernmentIdTypeWithoutExpiry(input.typeLabel)) return "none"
	return "unknown"
}

export function readHypervergeTransactionDocumentType(raw: unknown): string | null {
	if (!raw || typeof raw !== "object") return null
	const documentType = (raw as Record<string, unknown>).documentType
	if (typeof documentType === "string" && documentType.trim()) return documentType.trim()
	return findIdTypeInNode(raw)
}
