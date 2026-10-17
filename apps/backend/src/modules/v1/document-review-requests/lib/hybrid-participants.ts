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
