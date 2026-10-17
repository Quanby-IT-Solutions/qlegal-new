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

/**
 * True while a hybrid review with participants still needs the client's confirmation of the
 * signing setup. No payment link may exist (or be paid) in this state. Locked (paid) rows are past it.
 */
export function hybridSetupAwaitingConfirmation(row: {
	sessionMode: string
	hybridParticipants: unknown[] | null
	hybridSetupConfirmedAt: Date | null
	hybridSetupLockedAt: Date | null
}): boolean {
	if (row.hybridSetupLockedAt) return false
	if (row.sessionMode !== "hybrid" || (row.hybridParticipants?.length ?? 0) === 0) return false
	return !row.hybridSetupConfirmedAt
}

/**
 * Confirmation stamp after a participants save: only the client can confirm (in the same save);
 * any change to the setup otherwise needs a fresh confirmation.
 */
export function nextHybridSetupConfirmedAt(args: {
	isClient: boolean
	confirm: boolean | undefined
	changed: boolean
	previous: Date | null
	now: Date
}): Date | null {
	if (args.isClient && args.confirm) return args.now
	if (args.changed) return null
	return args.previous
}
