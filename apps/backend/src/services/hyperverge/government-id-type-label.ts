import { findIdTypeInNode, isGenericHypervergeValidationModuleName } from "./hyperverge-kyc-ocr"

export type GovernmentIdExpiryKind = "dated" | "none" | "unknown"

/** Human-readable government ID label from HyperVerge KYC `documentType` metadata. */
export function formatGovernmentIdTypeLabel(raw: string | null | undefined): string | null {
	const trimmed = raw?.trim()
	if (!trimmed || isGenericHypervergeValidationModuleName(trimmed)) return null
	const normalized = trimmed.toLowerCase()
	if (normalized.includes("passport")) return "Passport"
	if (normalized.includes("driver") || normalized.includes("licen")) return "Driver's License"
	if (
		normalized === "sys" ||
		normalized.includes("national id") ||
		normalized.includes("philid") ||
		normalized.includes("philsys")
	) {
		return "Philippine National ID"
	}
	if (normalized.includes("umid")) return "UMID"
	if (normalized.includes("sss")) return "SSS ID"
	if (normalized.includes("prc")) return "PRC ID"
	if (normalized.includes("postal")) return "Postal ID"
	if (normalized.includes("voter")) return "Voter's ID"
	return trimmed
}

/** True when this ID type commonly has no expiration (e.g. older PhilSys cards). */
export function isGovernmentIdTypeWithoutExpiry(typeLabel: string | null | undefined): boolean {
	if (!typeLabel?.trim()) return false
	const normalized = typeLabel.toLowerCase()
	return (
		normalized.includes("national id") ||
		normalized.includes("philid") ||
		normalized.includes("philsys")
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
