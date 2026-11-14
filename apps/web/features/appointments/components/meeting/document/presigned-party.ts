import type { SignerAppearance, SignerParticipant, SignerRole } from "./meeting-signer-types"

export type MeetingDocumentParticipationRole = "signer" | "viewer"

export function isPresignedMeetingParty(
	party: Pick<SignerParticipant, "signingStatus"> | undefined
): boolean {
	return party?.signingStatus === "pre_signed"
}

export function participationRoleForMeetingParty(
	party: Pick<SignerParticipant, "signingStatus"> | undefined,
	isEnp: boolean
): MeetingDocumentParticipationRole {
	if (isEnp) return "signer"
	return isPresignedMeetingParty(party) ? "viewer" : "signer"
}

/** Pre-signed viewers do not consume the quote's live-signer cap. */
export function countsTowardDocumentSignerCap(
	party: Pick<SignerParticipant, "userId" | "signingStatus"> | undefined,
	enpUserId: string | undefined
): boolean {
	if (!party) return true
	if (enpUserId && party.userId === enpUserId) return true
	return !isPresignedMeetingParty(party)
}

export function formatPresignedPartyBadge(party: {
	signingStatus?: "pre_signed" | "to_sign"
	signedAt?: string | null
	signedLocation?: string | null
}): { label: string; detail: string | null } | null {
	if (party.signingStatus !== "pre_signed") return null
	const date = party.signedAt?.trim() || ""
	const place = party.signedLocation?.trim() || ""
	const parts = [date, place].filter(Boolean)
	return {
		label: "Presigned",
		detail: parts.length ? parts.join(" · ") : null,
	}
}

export function buildMeetingDocumentSignerEntries(args: {
	userIds: string[]
	roles: Record<string, SignerRole>
	appearances: Record<string, SignerAppearance>
	enpUserId?: string
	participants: SignerParticipant[]
}): Array<{
	userId: string
	role: "notary" | "principal" | "witness"
	appearanceMode?: SignerAppearance
	participationRole: MeetingDocumentParticipationRole
}> {
	const uniqueOrdered = [...new Set(args.userIds)]
	return uniqueOrdered.map(userId => {
		if (userId === args.enpUserId) {
			return { userId, role: "notary" as const, participationRole: "signer" as const }
		}
		const party = args.participants.find(p => p.userId === userId)
		const role = (args.roles[userId] === "witness" ? "witness" : "principal") as
			| "principal"
			| "witness"
		return {
			userId,
			role,
			...(args.appearances[userId] ? { appearanceMode: args.appearances[userId] } : {}),
			participationRole: participationRoleForMeetingParty(party, false),
		}
	})
}
