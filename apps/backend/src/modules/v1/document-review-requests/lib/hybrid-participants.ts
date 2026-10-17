import {
	validateHybridParticipants,
	type HybridParticipant,
	type SignerAppearanceMode,
} from "@repo/contracts"

export function normalizeCreateParticipants(args: {
	sessionMode: "remote" | "in_person" | "hybrid"
	clientAppearanceMode: SignerAppearanceMode | null
	participants: HybridParticipant[]
	reservedEmails: string[]
}): HybridParticipant[] {
	if (args.sessionMode !== "hybrid") return []
	const rows = args.participants.map(p => ({ ...p, email: p.email.trim().toLowerCase() }))
	const error = validateHybridParticipants(rows, args.reservedEmails)
	if (error) throw new Error(error)
	return rows
}

/** Participants may be edited by either party until the quote is paid (setup locked). */
export function assertHybridParticipantsEditable(
	row: { sessionMode: string; status: string; hybridSetupLockedAt: Date | null },
	_viewer: "enp" | "client"
): void {
	if (row.sessionMode !== "hybrid") {
		throw new Error("Participants are only for hybrid notarizations.")
	}
	if (row.hybridSetupLockedAt || (row.status !== "pending" && row.status !== "quote_sent")) {
		throw new Error("Signing setup is locked because the quote has been paid.")
	}
}

/**
 * Returns true when the row should be stamped confirmed now; throws when a hybrid
 * review with participants is neither already confirmed nor confirmed by this call.
 */
export function assertHybridSetupConfirmed(
	row: { sessionMode: string; hybridParticipants: unknown[]; hybridSetupConfirmedAt: Date | null },
	confirmFlag: boolean | undefined
): boolean {
	if (row.sessionMode !== "hybrid" || row.hybridParticipants.length === 0) return false
	if (row.hybridSetupConfirmedAt) return false
	if (!confirmFlag) {
		throw new Error("Confirm your signing setup before accepting or paying the quote.")
	}
	return true
}
