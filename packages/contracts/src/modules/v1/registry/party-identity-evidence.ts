/** Shown in the notarial book when a party has no address on file. */
export const NOTARIAL_BOOK_ADDRESS_MISSING = "Address not on file"
/** Shown as the parties' location when none was recorded. */
export const NOTARIAL_BOOK_PARTIES_IN_PHILIPPINES = "All parties are within the Philippines"
/** Shown in the notarial book when identity verification recorded no ID type. */
export const NOTARIAL_BOOK_ID_TYPE_MISSING = "ID type not recorded"

type EvidenceRow = {
	name: string
	role: "principal" | "witness"
	governmentIdType: string
	governmentIdNumber?: string | null
}

/** What identity verification recorded for one party. Either part can be null. */
export type PartyGovernmentId = { idType: string | null; idNumber: string | null }

const NO_ID: PartyGovernmentId = { idType: null, idNumber: null }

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

function usableIdNumber(value: string | null | undefined): string | null {
	const trimmed = value?.trim() ?? ""
	return trimmed || null
}

/**
 * The ID type and number when every matching record agrees on each; a part the records disagree
 * on is null. Undefined when nothing matched.
 */
function agreedId(matches: readonly EvidenceRow[]): PartyGovernmentId | undefined {
	if (matches.length === 0) return undefined
	const types = new Set(matches.map(row => usableIdType(row.governmentIdType)))
	const numbers = new Set(matches.map(row => usableIdNumber(row.governmentIdNumber)))
	return {
		idType: types.size === 1 ? ([...types][0] ?? null) : null,
		idNumber: numbers.size === 1 ? ([...numbers][0] ?? null) : null,
	}
}

/**
 * The ID type and number identity verification recorded for one party in the notarial book.
 *
 * Evidence rows are keyed by the verified profile name, which can differ from the name typed on
 * the upload. Matching never borrows another party's ID; anything ambiguous returns nulls:
 * 1. Exact (case-blind) name. Several records that disagree -> null for the disagreeing part.
 * 2. Normalized name (punctuation, spacing). Same ambiguity rule.
 * 3. First + last name, only when exactly one record and exactly one act party in this role share
 *    it, and that record is not another party's own exact or normalized match.
 * 4. The act has a single party in this role and a single record for it.
 *
 * Known limit: a nickname or a different first/last name on the verified profile (e.g. "Jun Cruz"
 * vs "Juan Cruz") is not matched when the act has several parties in the role; it prints the
 * missing-ID wording. A proper fix needs the signer's user id on the evidence rows.
 *
 * @param actPartyNames names of every party on the act in this role, including `name`.
 */
export function resolvePartyGovernmentId(
	evidence: readonly EvidenceRow[] | null | undefined,
	name: string,
	role: "principal" | "witness",
	actPartyNames: readonly string[]
): PartyGovernmentId {
	const rows = (evidence ?? []).filter(row => row.role === role)
	if (rows.length === 0) return NO_ID

	const exact = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
	const exactResult = agreedId(rows.filter(row => exact(row.name, name)))
	if (exactResult !== undefined) return exactResult

	const key = normalizeName(name)
	const normalizedResult = agreedId(rows.filter(row => normalizeName(row.name) === key))
	if (normalizedResult !== undefined) return normalizedResult

	const otherParties = actPartyNames.filter(other => normalizeName(other) !== key)
	const ownedByOther = (row: EvidenceRow) =>
		otherParties.some(
			other => exact(row.name, other) || normalizeName(row.name) === normalizeName(other)
		)

	const short = firstAndLast(name)
	if (short.includes(" ")) {
		const records = rows.filter(row => firstAndLast(row.name) === short)
		const parties = actPartyNames.filter(other => firstAndLast(other) === short)
		if (records.length === 1 && parties.length === 1 && !ownedByOther(records[0]!)) {
			return agreedId(records) ?? NO_ID
		}
		if (records.length > 0) return NO_ID
	}

	if (actPartyNames.length === 1 && rows.length === 1 && !ownedByOther(rows[0]!)) {
		return agreedId(rows) ?? NO_ID
	}
	return NO_ID
}

/** The ID type only. Same matching as {@link resolvePartyGovernmentId}. */
export function resolvePartyGovernmentIdType(
	evidence: readonly EvidenceRow[] | null | undefined,
	name: string,
	role: "principal" | "witness",
	actPartyNames: readonly string[]
): string | null {
	return resolvePartyGovernmentId(evidence, name, role, actPartyNames).idType
}

/**
 * One line of competent evidence of identity: "Philippine National ID, No. CRN-1". The number is
 * omitted when none was captured, and a party with no ID type reads "ID type not recorded".
 */
export function formatPartyGovernmentIdEvidence(id: PartyGovernmentId): string {
	const type = id.idType ?? NOTARIAL_BOOK_ID_TYPE_MISSING
	return id.idNumber ? `${type}, No. ${id.idNumber}` : type
}
