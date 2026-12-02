/**
 * Signing turn for a meeting document, shared by the roster read, the DocOnChain signing-link
 * guard and the QSIGN field/complete guards so every surface agrees on whose turn it is.
 *
 * A signer is "current" when they have not signed and nobody with a lower signing order is still
 * unsigned. Signers who share a signing order are current together.
 */
export type SigningTurnRow = {
	signerUserId: string
	signingOrder: number
	status: string
	signerRole?: string | null
}

export function currentTurnSignerIds(rows: readonly SigningTurnRow[]): string[] {
	return rows
		.filter(
			row =>
				row.status !== "signed" &&
				!rows.some(other => other.signingOrder < row.signingOrder && other.status !== "signed")
		)
		.map(row => row.signerUserId)
}

/**
 * Roster turn: same-order signers are current together, and the ENP stays waiting
 * while any non-notary is still unsigned, even if the ENP's order is earlier.
 */
export function currentMeetingRosterTurnIds(rows: readonly SigningTurnRow[]): string[] {
	const pendingNonNotary = rows.some(row => row.status !== "signed" && row.signerRole !== "notary")
	if (!pendingNonNotary) return currentTurnSignerIds(rows)
	// The ENP waits even when ordered first or tied. Same-order non-notaries stay together.
	return currentTurnSignerIds(rows.filter(row => row.signerRole !== "notary"))
}

/** True when `signerUserId` is current. Unknown or already-signed signers are never current. */
export function isSignerTurn(rows: readonly SigningTurnRow[], signerUserId: string): boolean {
	return currentTurnSignerIds(rows).includes(signerUserId)
}
