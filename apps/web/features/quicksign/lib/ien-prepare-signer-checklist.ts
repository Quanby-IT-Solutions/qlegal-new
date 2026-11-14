import {
	signingPartyDisplayName,
	storedSigningPartyRole,
	type DocumentSigningPartyDetail,
} from "@repo/contracts"

import {
	effectiveAddSignerCap,
	formatPresignedPartyBadge,
} from "@/features/appointments/components/meeting/document/presigned-party"

export const IEN_PREPARE_SAVE_SIGNERS_HINT = "Save signers first"

export type IenPrepareChecklistParty = Pick<
	DocumentSigningPartyDetail,
	| "partyIndex"
	| "name"
	| "firstName"
	| "lastName"
	| "email"
	| "role"
	| "signingStatus"
	| "signedAt"
	| "signedLocation"
> & {
	email?: string | null
	signingStatus?: "pre_signed" | "to_sign" | null
}

export function shouldShowIenPrepareChecklist(args: {
	signingMode: "live" | "pre_signed" | null | undefined
	uploadPartyCount: number
}): boolean {
	return args.signingMode === "pre_signed" && args.uploadPartyCount > 0
}

export function shouldDisableIenPreparePlot(args: {
	signingMode: "live" | "pre_signed" | null | undefined
	uploadPartyCount: number
	signersConfirmed: boolean
	dirty?: boolean
}): boolean {
	if (!shouldShowIenPrepareChecklist(args)) return false
	return args.dirty === true || !args.signersConfirmed
}

export function isIenPreparePartyToSign(
	party: Pick<IenPrepareChecklistParty, "signingStatus">,
	signingMode: "live" | "pre_signed"
): boolean {
	if (party.signingStatus === "to_sign") return true
	if (party.signingStatus === "pre_signed") return false
	return signingMode !== "pre_signed"
}

export function normalizeChecklistEmail(value: string | null | undefined): string {
	return value?.trim().toLowerCase() ?? ""
}

export function resolveIenPreparePartyEmail(
	party: Pick<IenPrepareChecklistParty, "partyIndex" | "email">,
	party0Email?: string | null
): string {
	const own = normalizeChecklistEmail(party.email)
	if (own) return own
	if (party.partyIndex === 0) return normalizeChecklistEmail(party0Email)
	return ""
}

export function splitIenPrepareSignerName(party: IenPrepareChecklistParty): {
	firstName: string
	lastName: string
} {
	const firstName = party.firstName?.trim() ?? ""
	const lastName = party.lastName?.trim() ?? ""
	if (firstName && lastName) return { firstName, lastName }
	const parts = (party.name ?? "").trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: firstName || "Client", lastName: lastName || "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: lastName || "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

export type IenPrepareChecklistRowKind = "enp" | "to_sign" | "presigned"

export type IenPrepareChecklistRow = {
	key: string
	kind: IenPrepareChecklistRowKind
	label: string
	email: string
	roleLabel: string
	selectable: boolean
	checked: boolean
	disabled: boolean
	badge: { label: string; detail: string | null } | null
	signer?: { firstName: string; lastName: string; email: string; role: "principal" | "witness" }
}

function checklistSignerFromParty(
	party: IenPrepareChecklistParty,
	email: string
): NonNullable<IenPrepareChecklistRow["signer"]> {
	const names = splitIenPrepareSignerName(party)
	return {
		firstName: names.firstName,
		lastName: names.lastName,
		email,
		role:
			party.partyIndex === 0 || storedSigningPartyRole(party.role) === "client"
				? "principal"
				: "witness",
	}
}

export function buildIenPrepareChecklistRows(args: {
	parties: IenPrepareChecklistParty[]
	signingMode: "live" | "pre_signed"
	sessionEnp: { firstName?: string; lastName?: string; email?: string }
	party0Email?: string | null
	selectedEmails: string[]
}): IenPrepareChecklistRow[] {
	const selected = new Set(args.selectedEmails.map(normalizeChecklistEmail).filter(Boolean))
	const enpEmail = normalizeChecklistEmail(args.sessionEnp.email)
	const enpName = [args.sessionEnp.firstName, args.sessionEnp.lastName].filter(Boolean).join(" ").trim()
	const rows: IenPrepareChecklistRow[] = [
		{
			key: "enp",
			kind: "enp",
			label: enpName || "ENP (you)",
			email: args.sessionEnp.email?.trim() ?? "",
			roleLabel: "ENP · signs last",
			selectable: false,
			checked: true,
			disabled: true,
			badge: null,
		},
	]

	for (const party of args.parties) {
		const email = resolveIenPreparePartyEmail(party, args.party0Email)
		const toSign = isIenPreparePartyToSign(party, args.signingMode)
		const names = splitIenPrepareSignerName(party)
		const displayName = signingPartyDisplayName(party) || [names.firstName, names.lastName].join(" ").trim()
		const roleLabel =
			party.partyIndex === 0
				? "Principal"
				: storedSigningPartyRole(party.role) === "client"
					? "Client"
					: "Witness"
		if (!toSign) {
			rows.push({
				key: email || `presigned-${party.partyIndex}`,
				kind: "presigned",
				label: displayName || email || `Party ${party.partyIndex + 1}`,
				email: party.email?.trim() || email,
				roleLabel: "Viewer · Presigned",
				selectable: Boolean(email) && email !== enpEmail,
				checked: Boolean(email) && selected.has(email),
				disabled: !email,
				badge: formatPresignedPartyBadge({
					signingStatus: "pre_signed",
					signedAt: party.signedAt,
					signedLocation: party.signedLocation,
				}),
				signer: email ? checklistSignerFromParty(party, email) : undefined,
			})
			continue
		}
		rows.push({
			key: email || `to-sign-${party.partyIndex}`,
			kind: "to_sign",
			label: displayName || email || `Party ${party.partyIndex + 1}`,
			email,
			roleLabel,
			selectable: Boolean(email) && email !== enpEmail,
			checked: Boolean(email) && selected.has(email),
			disabled: !email,
			badge: null,
			signer: email ? checklistSignerFromParty(party, email) : undefined,
		})
	}
	return rows
}

export function defaultSelectedIenPrepareEmails(
	parties: IenPrepareChecklistParty[],
	signingMode: "live" | "pre_signed",
	party0Email?: string | null
): string[] {
	return parties
		.map(party => resolveIenPreparePartyEmail(party, party0Email))
		.filter(Boolean)
}

export function ienPrepareSignerCap(args: {
	storedCap: number
	parties: IenPrepareChecklistParty[]
	signingMode: "live" | "pre_signed"
}): number {
	const toSign = args.parties.filter(party => isIenPreparePartyToSign(party, args.signingMode))
	return effectiveAddSignerCap({
		storedCap: args.storedCap,
		presignedDocument: args.signingMode === "pre_signed",
		participants: [
			{ userId: "enp", signingStatus: "to_sign" as const },
			...toSign.map((party, index) => ({
				userId: resolveIenPreparePartyEmail(party) || `to-sign-${index}`,
				signingStatus: "to_sign" as const,
			})),
		],
		enpUserId: "enp",
	})
}

export function quoteSignersFromChecklistSelection(rows: IenPrepareChecklistRow[]): {
	additionalPrincipals: { firstName: string; lastName: string; email: string }[]
	witnesses: { firstName: string; lastName: string; email: string }[]
	presignedViewers: { firstName: string; lastName: string; email: string }[]
} {
	const selected = rows.filter(row => row.kind === "to_sign" && row.checked && row.signer)
	const principals = selected.filter(row => row.signer?.role === "principal").map(row => ({
		firstName: row.signer!.firstName,
		lastName: row.signer!.lastName,
		email: row.signer!.email,
	}))
	const witnesses = selected.filter(row => row.signer?.role === "witness").map(row => ({
		firstName: row.signer!.firstName,
		lastName: row.signer!.lastName,
		email: row.signer!.email,
	}))
	const presignedViewers = rows
		.filter(row => row.kind === "presigned" && row.checked && row.signer)
		.map(row => ({
			firstName: row.signer!.firstName,
			lastName: row.signer!.lastName,
			email: row.signer!.email,
		}))
	return { additionalPrincipals: principals, witnesses, presignedViewers }
}
