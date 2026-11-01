/** Shown in the notarial book when a party has no address on file. */
export const NOTARIAL_BOOK_ADDRESS_MISSING = "Address not on file"
/** Shown in the notarial book when identity verification recorded no ID type. */
export const NOTARIAL_BOOK_ID_TYPE_MISSING = "ID type not recorded"

type EvidenceRow = { name: string; role: "principal" | "witness"; governmentIdType: string }

function normalizeName(value: string): string {
	return value
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s]/gu, " ")
		.replace(/\s+/g, " ")
		.trim()
}

function firstAndLast(value: string): string {
	const tokens = normalizeName(value).split(" ").filter(Boolean)
	if (tokens.length < 2) return tokens.join(" ")
	return `${tokens[0]} ${tokens[tokens.length - 1]}`
}

function usableIdType(value: string | null | undefined): string | null {
	const trimmed = value?.trim() ?? ""
	if (!trimmed || trimmed === "—" || trimmed === "-") return null
	return trimmed
}

/**
 * The ID type identity verification recorded for one party in the notarial book.
 * The evidence row is keyed by the verified profile name, which can differ from the name typed on
 * the upload (case, punctuation, middle name). Match exact, then normalized, then first+last name,
 * then fall back to the only row for that role when the act has a single party of that role.
 * Returns null when no usable ID type is recorded.
 */
export function resolvePartyGovernmentIdType(
	evidence: readonly EvidenceRow[] | null | undefined,
	name: string,
	role: "principal" | "witness",
	partyCountForRole: number
): string | null {
	const rows = (evidence ?? []).filter(row => row.role === role)
	if (rows.length === 0) return null
	const key = normalizeName(name)
	const short = firstAndLast(name)
	const match =
		rows.find(row => row.name.trim().toLowerCase() === name.trim().toLowerCase()) ??
		rows.find(row => normalizeName(row.name) === key) ??
		rows.find(row => short.includes(" ") && firstAndLast(row.name) === short) ??
		(partyCountForRole === 1 && rows.length === 1 ? rows[0] : undefined)
	return usableIdType(match?.governmentIdType)
}
