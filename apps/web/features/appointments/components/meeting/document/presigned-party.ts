import { PRE_SIGNED_SESSION_SIGNER_COUNT_MIN } from "@repo/contracts"

import type { SignerAppearance, SignerParticipant, SignerRole } from "./meeting-signer-types"

export type MeetingDocumentParticipationRole = "signer" | "viewer"

export function isPresignedMeetingParty(
	party: Pick<SignerParticipant, "signingStatus"> | undefined
): boolean {
	return party?.signingStatus === "pre_signed"
}

type LiveRosterParticipant = Pick<SignerParticipant, "userId" | "role" | "signingStatus"> &
	Partial<Pick<SignerParticipant, "onUploadList" | "pendingJoin" | "documentUploaderRequesterOnly">>

/**
 * Keep ENP + rostered non–pre-signed participants who have joined (or have an account).
 * Drops orphan assignment IDs, pending invites, requester-only uploaders, and pre_signed auto-viewers.
 */
export function isLiveRosterSignerUserId(
	userId: string,
	args: {
		participants: LiveRosterParticipant[]
		enpUserId?: string
	}
): boolean {
	if (args.enpUserId && userId === args.enpUserId) return true
	const party = args.participants.find(p => p.userId === userId)
	if (!party) return false
	if (party.pendingJoin) return false
	if (party.documentUploaderRequesterOnly) return false
	return !isPresignedMeetingParty(party)
}

/** Filter an ordered id list to live roster signers only (ENP always kept). */
export function filterLiveRosterSignerUserIds(args: {
	userIds: string[]
	participants: LiveRosterParticipant[]
	enpUserId?: string
}): string[] {
	const filtered = args.userIds.filter(userId => isLiveRosterSignerUserId(userId, args))
	if (args.enpUserId && !filtered.includes(args.enpUserId)) filtered.push(args.enpUserId)
	return filtered
}

/**
 * Add Signers default: ENP + parties who still need to sign in session.
 * Pre-signed parties are auto-included as viewers on save — never pre-checked here.
 * Live documents start with the ENP plus the signers the uploader listed on this document
 * (`onUploadList`) who can be assigned now, up to the document's signer cap. Invitees who
 * have not joined stay unselected. Without an upload list: ENP only.
 */
export function defaultLiveSignerUserIds(args: {
	participants: LiveRosterParticipant[]
	enpUserId?: string
	existingUserIds?: string[]
	/** This document's signer cap, ENP included. */
	maxSignerCount?: number
}): string[] {
	const existing = args.existingUserIds ?? []
	if (existing.length > 0) {
		return filterLiveRosterSignerUserIds({
			userIds: existing,
			participants: args.participants,
			enpUserId: args.enpUserId,
		})
	}
	const hasPresigned = args.participants.some(party => isPresignedMeetingParty(party))
	if (!hasPresigned) {
		const selected = args.enpUserId ? [args.enpUserId] : []
		const cap = args.maxSignerCount ?? Number.POSITIVE_INFINITY
		for (const party of args.participants) {
			if (selected.length >= cap) break
			if (!party.onUploadList || party.pendingJoin || party.documentUploaderRequesterOnly) continue
			if (party.role === "enp" || party.userId === args.enpUserId) continue
			if (!selected.includes(party.userId)) selected.push(party.userId)
		}
		return selected
	}
	return args.participants
		.filter(
			participant =>
				(args.enpUserId && participant.userId === args.enpUserId) ||
				participant.role === "enp" ||
				(!participant.pendingJoin &&
					participant.signingStatus !== "pre_signed" &&
					!participant.documentUploaderRequesterOnly)
		)
		.map(participant => participant.userId)
}

export function participationRoleForMeetingParty(
	party: Pick<SignerParticipant, "signingStatus"> | undefined,
	isEnp: boolean
): MeetingDocumentParticipationRole {
	if (isEnp) return "signer"
	return isPresignedMeetingParty(party) ? "viewer" : "signer"
}

/**
 * Document Add-Signer ceiling: for mixed/pre-signed files, raise a too-low stored
 * quote cap to the live count (ENP + every `to_sign` participant).
 */
export function effectiveAddSignerCap(args: {
	storedCap: number
	presignedDocument: boolean
	participants: Array<Pick<SignerParticipant, "userId" | "signingStatus">>
	enpUserId?: string
}): number {
	if (!args.presignedDocument) return args.storedCap
	const toSignCount = args.participants.filter(
		party => party.signingStatus === "to_sign" && party.userId !== args.enpUserId
	).length
	const liveCap = Math.max(PRE_SIGNED_SESSION_SIGNER_COUNT_MIN, 1 + toSignCount)
	return Math.max(args.storedCap, liveCap)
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
