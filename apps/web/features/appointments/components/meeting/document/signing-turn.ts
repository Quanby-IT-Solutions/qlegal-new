/** Who must sign next on a meeting document, derived from the signer roster. */
export type TurnRosterRow = {
	userId?: string | null
	displayName?: string | null
	sequence: number
	status: "signed" | "current" | "waiting"
}

/** Roster placeholders the server sends when it has no real name. */
const PLACEHOLDER_NAMES = new Set(["signer", "user"])

function usableName(name: string | null | undefined): string | null {
	const trimmed = name?.trim()
	if (!trimmed || PLACEHOLDER_NAMES.has(trimmed.toLowerCase())) return null
	return trimmed
}

/**
 * Signers whose turn it is: unsigned, with nobody earlier in the order still unsigned. Signers
 * who share a sequence number are current together. Mirrors the server's turn rule, and reads
 * `signed` from the (possibly locally overridden) roster rather than the server's `current` flag.
 */
export function currentSigners<T extends TurnRosterRow>(rows: readonly T[]): T[] {
	return rows.filter(
		row =>
			row.status !== "signed" &&
			!rows.some(other => other.sequence < row.sequence && other.status !== "signed")
	)
}

/** "A", "A and B", "A, B and C"; blank names are counted rather than shown. */
export function describeSigners(names: readonly (string | null | undefined)[]): string | null {
	if (names.length === 0) return null
	const named = names.map(usableName).filter((name): name is string => name !== null)
	const unnamed = names.length - named.length
	const parts = [...named]
	if (unnamed > 0) {
		if (named.length === 0) {
			parts.push(unnamed === 1 ? "another signer" : `${unnamed} signers`)
		} else {
			parts.push(unnamed === 1 ? "1 other signer" : `${unnamed} other signers`)
		}
	}
	if (parts.length === 1) return parts[0]!
	return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`
}

/** "Waiting for Maria Santos to sign." or null when nobody is current. */
export function waitingForSignersText(
	rows: readonly TurnRosterRow[],
	excludeUserId?: string
): string | null {
	const who = describeSigners(
		currentSigners(rows)
			.filter(row => !excludeUserId || row.userId !== excludeUserId)
			.map(row => row.displayName)
	)
	return who ? `Waiting for ${who} to sign.` : null
}
