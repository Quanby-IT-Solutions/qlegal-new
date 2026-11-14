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

/** True when `signerUserId` is current. Unknown or already-signed signers are never current. */
export function isSignerTurn(rows: readonly SigningTurnRow[], signerUserId: string): boolean {
	return currentTurnSignerIds(rows).includes(signerUserId)
}
