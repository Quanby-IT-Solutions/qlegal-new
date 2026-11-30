import type { SignerAccountMatch } from "@repo/contracts"

/**
 * QUA-762 signer email lookup: pure helpers kept apart from the query so the
 * privacy rules (what is matched, what is returned) are unit tested.
 */

export const SIGNER_ACCOUNT_SEARCH_RATE_LIMIT = {
	/** Debounced typing plus the open-list refresh stays well under this. */
	limit: 60,
	windowMs: 60_000,
	message: "Too many account searches. Wait a moment, then try again.",
} as const

/**
 * Lowercased prefix term with LIKE wildcards stripped. Null when the term is too short
 * to search, so a one- or two-letter query never lists the directory.
 */
export function signerAccountSearchTerm(query: string, minLength: number): string | null {
	const term = query
		.trim()
		.toLowerCase()
		.replace(/[%_\\]/g, "")
		.replace(/\s+/g, " ")
	if (term.length < minLength) return null
	return term
}

/** A query with `@` only matches emails; anything else may also match legal names. */
export function signerAccountSearchMatchesNames(term: string): boolean {
	return !term.includes("@")
}

type NameSource = {
	firstName?: string | null
	middleName?: string | null
	lastName?: string | null
	suffix?: string | null
}

export type SignerAccountSearchRow = {
	email: string | null
	canonical: NameSource | null
	client: NameSource | null
	enp: NameSource | null
}

function clean(value: string | null | undefined): string {
	return value?.trim().replace(/\s+/g, " ") ?? ""
}

function hasName(source: NameSource | null): source is NameSource {
	return Boolean(source && (clean(source.firstName) || clean(source.lastName)))
}

/**
 * The account's structured legal name: canonical identity name first, then the ENP
 * profile, then the client profile. Empty parts are omitted, and `users.name` is never
 * split into parts.
 */
export function toSignerAccountMatch(row: SignerAccountSearchRow): SignerAccountMatch | null {
	const email = clean(row.email).toLowerCase()
	if (!email) return null
	const source = [row.canonical, row.enp, row.client].find(hasName) ?? null
	const match: SignerAccountMatch = { email }
	if (!source) return match
	const firstName = clean(source.firstName)
	const middleName = clean(source.middleName)
	const lastName = clean(source.lastName)
	const suffix = clean(source.suffix)
	if (firstName) match.firstName = firstName
	if (middleName) match.middleName = middleName
	if (lastName) match.lastName = lastName
	if (suffix) match.suffix = suffix
	return match
}

/** One result per email, in query order, capped. */
export function dedupeSignerAccountMatches(
	rows: SignerAccountSearchRow[],
	max: number
): SignerAccountMatch[] {
	const seen = new Set<string>()
	const out: SignerAccountMatch[] = []
	for (const row of rows) {
		const match = toSignerAccountMatch(row)
		if (!match || seen.has(match.email)) continue
		seen.add(match.email)
		out.push(match)
		if (out.length >= max) break
	}
	return out
}
