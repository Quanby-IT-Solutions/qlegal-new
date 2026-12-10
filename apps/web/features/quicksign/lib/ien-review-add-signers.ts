import type { DocumentSigningPartyDetail } from "@repo/contracts"

import type { SignerParticipant, SignerRole } from "@/features/appointments/components/meeting/document/meeting-signer-types"
import { effectiveAddSignerCap } from "@/features/appointments/components/meeting/document/presigned-party"

export const IEN_REVIEW_PARTY_ID_PREFIX = "qs-party:"

export type IenReviewUploadParty = Pick<
	DocumentSigningPartyDetail,
	| "partyIndex"
	| "requesterOnly"
	| "name"
	| "firstName"
	| "lastName"
	| "email"
	| "role"
	| "signingStatus"
	| "signedAt"
	| "signedLocation"
	| "appearanceMode"
>

export type IenReviewEnpIdentity = {
	userId: string
	email: string
	firstName: string
	lastName: string
	displayName?: string
}

export type IenReviewSetQuoteSignersInput = {
	additionalPrincipals: { firstName: string; lastName: string; email: string }[]
	additionalEnps: { firstName: string; lastName: string; email: string }[]
	witnesses: { firstName: string; lastName: string; email: string }[]
	presignedViewers: { firstName: string; lastName: string; email: string }[]
}

function normalizeEmail(value: string | null | undefined): string {
	return value?.trim().toLowerCase() ?? ""
}

export function ienReviewPartyUserId(email: string): string {
	return `${IEN_REVIEW_PARTY_ID_PREFIX}${normalizeEmail(email)}`
}

export function emailFromIenReviewPartyUserId(userId: string): string | null {
	if (!userId.startsWith(IEN_REVIEW_PARTY_ID_PREFIX)) return null
	const email = userId.slice(IEN_REVIEW_PARTY_ID_PREFIX.length).trim().toLowerCase()
	return email || null
}

export function resolveIenReviewPartyEmail(
	party: IenReviewUploadParty,
	party0Email?: string | null
): string {
	const own = normalizeEmail(party.email)
	if (own) return own
	if (party.partyIndex === 0) return normalizeEmail(party0Email)
	return ""
}

export function splitIenReviewPartyName(party: IenReviewUploadParty): {
	firstName: string
	lastName: string
	displayName: string
} {
	const firstName = party.firstName?.trim() ?? ""
	const lastName = party.lastName?.trim() ?? ""
	if (firstName && lastName) {
		return { firstName, lastName, displayName: `${firstName} ${lastName}`.trim() }
	}
	const parts = (party.name ?? "").trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) {
		const resolvedFirst = firstName || "Client"
		const resolvedLast = lastName || "."
		return {
			firstName: resolvedFirst,
			lastName: resolvedLast,
			displayName: `${resolvedFirst} ${resolvedLast}`.trim(),
		}
	}
	if (parts.length === 1) {
		return {
			firstName: parts[0]!,
			lastName: lastName || ".",
			displayName: party.name?.trim() || parts[0]!,
		}
	}
	return {
		firstName: parts[0]!,
		lastName: parts.slice(1).join(" "),
		displayName: party.name?.trim() || parts.join(" "),
	}
}

export function intendedRoleForReviewParty(
	party: IenReviewUploadParty
): "principal" | "witness" {
	if (party.role === "witness") return "witness"
	return "principal"
}

export function isReviewPartyToSign(party: IenReviewUploadParty): boolean {
	return party.signingStatus !== "pre_signed"
}

export function buildIenReviewSignerParticipants(args: {
	parties: IenReviewUploadParty[]
	party0Email?: string | null
	enp: IenReviewEnpIdentity
}): SignerParticipant[] {
	const enpEmail = normalizeEmail(args.enp.email)
	const enpName =
		args.enp.displayName?.trim() ||
		[args.enp.firstName, args.enp.lastName].filter(Boolean).join(" ").trim() ||
		args.enp.email ||
		"ENP"
	const participants: SignerParticipant[] = [
		{
			userId: args.enp.userId,
			displayName: enpName,
			email: args.enp.email,
			role: "enp",
		},
	]
	const seen = new Set<string>(enpEmail ? [enpEmail] : [])
	for (const party of [...args.parties].sort((a, b) => a.partyIndex - b.partyIndex)) {
		// "I'm not a signer": the uploader (party 0) is not added as a signer.
		if (party.partyIndex === 0 && party.requesterOnly) continue
		const email = resolveIenReviewPartyEmail(party, args.party0Email)
		if (!email || seen.has(email)) continue
		seen.add(email)
		const names = splitIenReviewPartyName(party)
		const signingStatus =
			party.signingStatus === "pre_signed" || party.signingStatus === "to_sign"
				? party.signingStatus
				: undefined
		participants.push({
			userId: ienReviewPartyUserId(email),
			displayName: names.displayName,
			email,
			role: party.partyIndex === 0 ? "client" : "guest_signer",
			intendedSignerRole: intendedRoleForReviewParty(party),
			appearanceMode: party.appearanceMode === "remote" ? "remote" : "in_person",
			signingStatus,
			signedAt: party.signedAt,
			signedLocation: party.signedLocation,
		})
	}
	return participants
}

export function defaultIenReviewSelectedUserIds(participants: SignerParticipant[]): string[] {
	return participants
		.filter(
			participant =>
				participant.role === "enp" ||
				participant.signingStatus !== "pre_signed"
		)
		.map(participant => participant.userId)
}

export function selectedIenReviewUserIdsFromSignatories(args: {
	participants: SignerParticipant[]
	enpUserId: string
	savedEmails: string[]
}): string[] {
	const saved = new Set(args.savedEmails.map(normalizeEmail).filter(Boolean))
	if (saved.size === 0) return defaultIenReviewSelectedUserIds(args.participants)
	// Live Signers only — saved pre_signed viewers stay auto-included on the next save.
	const selected = args.participants
		.filter(
			participant =>
				participant.userId === args.enpUserId ||
				(participant.signingStatus !== "pre_signed" &&
					saved.has(normalizeEmail(participant.email)))
		)
		.map(participant => participant.userId)
	if (!selected.includes(args.enpUserId)) selected.push(args.enpUserId)
	return selected
}

export function signerRolesFromIenReviewParticipants(
	participants: SignerParticipant[]
): Record<string, SignerRole> {
	const roles: Record<string, SignerRole> = {}
	for (const participant of participants) {
		if (participant.role === "enp" || !participant.intendedSignerRole) continue
		roles[participant.userId] = participant.intendedSignerRole
	}
	return roles
}

export function addSignerCapForIenReviewParties(args: {
	participants: SignerParticipant[]
	enpUserId: string
}): number {
	return effectiveAddSignerCap({
		storedCap: 1,
		presignedDocument: true,
		participants: args.participants,
		enpUserId: args.enpUserId,
	})
}

function ienReviewPartyRow(participant: SignerParticipant): {
	firstName: string
	lastName: string
	email: string
} {
	const names = splitIenReviewPartyName({
		partyIndex: 0,
		name: participant.displayName,
		email: participant.email,
		signedAt: participant.signedAt ?? null,
		signedLocation: participant.signedLocation ?? null,
	})
	return {
		firstName: names.firstName,
		lastName: names.lastName,
		email: participant.email,
	}
}

/**
 * Selected IDs drive live Signers only. Every upload party already marked
 * `pre_signed` is always included as a Viewer — the ENP does not check them.
 */
export function buildIenReviewSetQuoteSignersInput(args: {
	selectedUserIds: string[]
	roles: Record<string, SignerRole>
	participants: SignerParticipant[]
	enpUserId: string
}): IenReviewSetQuoteSignersInput {
	const byId = new Map(args.participants.map(participant => [participant.userId, participant]))
	const additionalPrincipals: IenReviewSetQuoteSignersInput["additionalPrincipals"] = []
	const witnesses: IenReviewSetQuoteSignersInput["witnesses"] = []
	const seen = new Set<string>()
	for (const userId of args.selectedUserIds) {
		if (userId === args.enpUserId) continue
		const participant = byId.get(userId)
		const email = normalizeEmail(participant?.email)
		if (!participant || !email || seen.has(email)) continue
		// Pre-signed parties are auto-viewers — never treat a checked one as a live Signer.
		if (participant.signingStatus === "pre_signed") continue
		seen.add(email)
		const row = ienReviewPartyRow(participant)
		if ((args.roles[userId] ?? participant.intendedSignerRole) === "witness") {
			witnesses.push(row)
		} else {
			additionalPrincipals.push(row)
		}
	}
	const presignedViewers: IenReviewSetQuoteSignersInput["presignedViewers"] = []
	const viewerSeen = new Set<string>()
	for (const participant of args.participants) {
		if (participant.userId === args.enpUserId) continue
		if (participant.signingStatus !== "pre_signed") continue
		const email = normalizeEmail(participant.email)
		if (!email || viewerSeen.has(email) || seen.has(email)) continue
		viewerSeen.add(email)
		presignedViewers.push(ienReviewPartyRow(participant))
	}
	return {
		additionalPrincipals,
		additionalEnps: [],
		witnesses,
		presignedViewers,
	}
}

export type IenReviewSignerRosterRow = {
	key: string
	name: string
	sub: string
	viewer: boolean
}

/**
 * Mobile Witnesses card: read-only roster. Before signers are saved only the already-signed
 * upload parties show (as Viewers); after, the live Signers, then the ENP (signs last), then
 * the Viewers.
 */
export function ienReviewSignerRosterRows(args: {
	participants: SignerParticipant[]
	enpUserId: string
	selectedUserIds: string[]
	signersConfirmed: boolean
}): IenReviewSignerRosterRow[] {
	const rows: IenReviewSignerRosterRow[] = []
	if (args.signersConfirmed) {
		const selected = new Set(args.selectedUserIds)
		for (const participant of args.participants) {
			if (participant.userId === args.enpUserId) continue
			if (participant.signingStatus === "pre_signed" || !selected.has(participant.userId)) continue
			rows.push({
				key: participant.userId,
				name: participant.displayName,
				sub: `${participant.intendedSignerRole === "witness" ? "Witness" : "Principal"} · signs in session`,
				viewer: false,
			})
		}
		const enp = args.participants.find(participant => participant.userId === args.enpUserId)
		if (enp) {
			rows.push({ key: enp.userId, name: enp.displayName, sub: "ENP · signs last", viewer: false })
		}
	}
	for (const participant of args.participants) {
		if (participant.userId === args.enpUserId || participant.signingStatus !== "pre_signed")
			continue
		rows.push({
			key: participant.userId,
			name: participant.displayName,
			sub: "Uploaded party · already signed",
			viewer: true,
		})
	}
	return rows
}

export function formatIenReviewPartySummary(
	parties: IenReviewUploadParty[],
	saved?: { toSignCount: number; viewerCount: number } | null
): string {
	const toSign = saved ? saved.toSignCount : parties.filter(party => party.signingStatus === "to_sign").length
	const presigned = saved
		? saved.viewerCount
		: parties.filter(party => party.signingStatus === "pre_signed").length
	const parts = [`${parties.length} uploaded part${parties.length === 1 ? "y" : "ies"}`]
	if (toSign) parts.push(`${toSign} still need to sign`)
	if (presigned) parts.push(`${presigned} already signed (Viewer)`)
	return parts.join(" — ")
}

export function savedIenReviewSignerCounts(
	signatories: Array<{ role?: string | null; signedAt?: string | null }>
): { toSignCount: number; viewerCount: number } {
	const parties = signatories.filter(signatory => signatory.role !== "notary")
	return {
		toSignCount: parties.filter(signatory => !signatory.signedAt).length,
		viewerCount: parties.filter(signatory => Boolean(signatory.signedAt)).length,
	}
}
