import {
	EXPECTED_SESSION_SIGNER_COUNT_MAX,
	PRE_SIGNED_SESSION_SIGNER_COUNT_MIN,
	storedSigningPartyRole,
} from "@repo/contracts"

export const CONFIRM_SIGNERS_BEFORE_PLOT_MESSAGE =
	"Add or confirm signers first, then plot signature fields."

export type ChecklistSigningMode = "live" | "pre_signed"

export type ChecklistUploadParty = {
	partyIndex: number
	name?: string | null
	firstName?: string | null
	lastName?: string | null
	email?: string | null
	role?: string | null
	signingStatus?: "pre_signed" | "to_sign" | null
	signedAt?: string | null
	signedLocation?: string | null
}

export type ChecklistSignerInput = {
	firstName: string
	lastName: string
	email: string
}

export function normalizeSignerEmail(value: string | null | undefined): string {
	return value?.trim().toLowerCase() ?? ""
}

export function splitSignerName(args: {
	name?: string | null
	firstName?: string | null
	lastName?: string | null
}): { firstName: string; lastName: string } {
	const firstName = args.firstName?.trim() ?? ""
	const lastName = args.lastName?.trim() ?? ""
	if (firstName && lastName) return { firstName, lastName }
	const parts = (args.name ?? "").trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: firstName || "Client", lastName: lastName || "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: lastName || "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

/** Pre-signed parties (and older pre_signed rows with no status) are viewers, not session signers. */
export function isUploadPartyToSign(
	party: Pick<ChecklistUploadParty, "signingStatus">,
	signingMode: ChecklistSigningMode
): boolean {
	if (party.signingStatus === "to_sign") return true
	if (party.signingStatus === "pre_signed") return false
	return signingMode !== "pre_signed"
}

export function shouldShowIenPrepareChecklist(args: {
	signingMode: ChecklistSigningMode | null | undefined
	uploadPartyCount: number
}): boolean {
	return args.signingMode === "pre_signed" && args.uploadPartyCount > 0
}

/** Gate QuickSign generatePlotLink only for pre_signed review docs that have upload parties. */
export function shouldGateQuicksignGeneratePlotLink(args: {
	signingMode: ChecklistSigningMode | null | undefined
	signersConfirmedAt: Date | string | null | undefined
	uploadPartyCount: number
}): boolean {
	if (!shouldShowIenPrepareChecklist(args)) return false
	return !args.signersConfirmedAt
}

export function effectivePreSignedSignerCap(args: {
	storedCap: number
	toSignCount: number
}): number {
	const liveCap = Math.min(
		EXPECTED_SESSION_SIGNER_COUNT_MAX,
		Math.max(PRE_SIGNED_SESSION_SIGNER_COUNT_MIN, 1 + args.toSignCount)
	)
	return Math.max(args.storedCap, liveCap)
}

export function resolveUploadPartyEmail(
	party: Pick<ChecklistUploadParty, "partyIndex" | "email">,
	party0Email?: string | null
): string {
	const own = normalizeSignerEmail(party.email)
	if (own) return own
	if (party.partyIndex === 0) return normalizeSignerEmail(party0Email)
	return ""
}

export type PlannedPreSignedChecklistSigners = {
	primaryPrincipal: ChecklistSignerInput | null
	additionalPrincipals: ChecklistSignerInput[]
	witnesses: ChecklistSignerInput[]
}

export type PlanPreSignedChecklistResult =
	| { ok: true; plan: PlannedPreSignedChecklistSigners }
	| { ok: false; error: string }

function signerInputFromParty(
	party: ChecklistUploadParty,
	email: string
): ChecklistSignerInput {
	const names = splitSignerName(party)
	return { firstName: names.firstName, lastName: names.lastName, email }
}

/**
 * Build the QuickSign signer rows to persist for an IEN prepare-screen checklist
 * save. Selected `to_sign` parties become principals/witnesses. Presigned and
 * unselected parties are omitted (viewers / not enrolled).
 *
 * Does not require an existing primary QuickSign principal.
 */
export function planPreSignedChecklistSigners(args: {
	selectedEmails: string[]
	uploadParties: ChecklistUploadParty[]
	signingMode?: ChecklistSigningMode
	party0Email?: string | null
	enpEmail?: string | null
	storedCap?: number
}): PlanPreSignedChecklistResult {
	const signingMode = args.signingMode ?? "pre_signed"
	const enpEmail = normalizeSignerEmail(args.enpEmail)
	const selected = [
		...new Set(args.selectedEmails.map(normalizeSignerEmail).filter(Boolean)),
	]
	if (enpEmail) {
		const selectedEnp = selected.filter(email => email === enpEmail)
		if (selectedEnp.length) {
			return { ok: false, error: "The notary is already included and cannot be added as a party signer." }
		}
	}

	const partiesByEmail = new Map<string, ChecklistUploadParty>()
	for (const party of args.uploadParties) {
		const email = resolveUploadPartyEmail(party, args.party0Email)
		if (!email) continue
		if (!partiesByEmail.has(email)) partiesByEmail.set(email, party)
	}

	const toSignCount = args.uploadParties.filter(party =>
		isUploadPartyToSign(party, signingMode)
	).length
	const cap = effectivePreSignedSignerCap({
		storedCap: args.storedCap ?? 0,
		toSignCount,
	})
	if (1 + selected.length > cap) {
		return {
			ok: false,
			error: `This document allows up to ${cap} signers including the notary.`,
		}
	}

	const selectedParties: { party: ChecklistUploadParty; email: string }[] = []
	for (const email of selected) {
		const party = partiesByEmail.get(email)
		if (!party) {
			return { ok: false, error: "Each selected signer must be one of the uploaded parties." }
		}
		if (!isUploadPartyToSign(party, signingMode)) {
			return {
				ok: false,
				error: "Presigned parties stay viewers and cannot be added as session signers.",
			}
		}
		selectedParties.push({ party, email })
	}

	const principals: ChecklistSignerInput[] = []
	const witnesses: ChecklistSignerInput[] = []
	const ordered = [...selectedParties].sort((a, b) => a.party.partyIndex - b.party.partyIndex)
	for (const { party, email } of ordered) {
		const input = signerInputFromParty(party, email)
		const isPrincipal = party.partyIndex === 0 || storedSigningPartyRole(party.role) === "client"
		if (isPrincipal) principals.push(input)
		else witnesses.push(input)
	}

	return {
		ok: true,
		plan: {
			primaryPrincipal: principals[0] ?? null,
			additionalPrincipals: principals.slice(1),
			witnesses,
		},
	}
}

export type ChecklistMeetingAssignment = {
	email: string
	role: "notary" | "principal" | "witness"
	participationRole: "signer" | "viewer"
}

/**
 * Meeting enrollment after finalize / setQuoteSigners: selected to_sign parties
 * and the ENP are signers. Presigned upload parties and unselected to_sign
 * parties are not enrolled (presigned remain viewers).
 */
export function meetingAssignmentsFromChecklistPlan(args: {
	plan: PlannedPreSignedChecklistSigners
	enpEmail: string
	uploadParties: ChecklistUploadParty[]
	signingMode?: ChecklistSigningMode
	party0Email?: string | null
}): ChecklistMeetingAssignment[] {
	const signingMode = args.signingMode ?? "pre_signed"
	const assigned = new Map<string, ChecklistMeetingAssignment>()
	const add = (row: ChecklistMeetingAssignment) => {
		const email = normalizeSignerEmail(row.email)
		if (!email || assigned.has(email)) return
		assigned.set(email, { ...row, email })
	}

	if (args.plan.primaryPrincipal) {
		add({
			email: args.plan.primaryPrincipal.email,
			role: "principal",
			participationRole: "signer",
		})
	}
	for (const principal of args.plan.additionalPrincipals) {
		add({ email: principal.email, role: "principal", participationRole: "signer" })
	}
	for (const witness of args.plan.witnesses) {
		add({ email: witness.email, role: "witness", participationRole: "signer" })
	}
	add({
		email: args.enpEmail,
		role: "notary",
		participationRole: "signer",
	})

	for (const party of args.uploadParties) {
		const email = resolveUploadPartyEmail(party, args.party0Email)
		if (!email || assigned.has(email)) continue
		if (!isUploadPartyToSign(party, signingMode)) {
			// Presigned viewers are intentionally omitted from meeting signer rows.
			continue
		}
		// Unselected to_sign: also omitted.
	}

	return [...assigned.values()]
}

export function uploadPartiesFromUnknown(details: unknown): ChecklistUploadParty[] {
	if (!details || typeof details !== "object" || Array.isArray(details)) return []
	const parties = (details as { parties?: unknown }).parties
	if (!Array.isArray(parties)) return []
	return parties.map((party, index) => {
		if (!party || typeof party !== "object" || Array.isArray(party)) {
			return { partyIndex: index }
		}
		const row = party as Record<string, unknown>
		const signingStatus =
			row.signingStatus === "to_sign" || row.signingStatus === "pre_signed"
				? row.signingStatus
				: null
		return {
			partyIndex: typeof row.partyIndex === "number" ? row.partyIndex : index,
			name: typeof row.name === "string" ? row.name : null,
			firstName: typeof row.firstName === "string" ? row.firstName : null,
			lastName: typeof row.lastName === "string" ? row.lastName : null,
			email: typeof row.email === "string" ? row.email : null,
			role: typeof row.role === "string" ? row.role : null,
			signingStatus,
			signedAt: typeof row.signedAt === "string" ? row.signedAt : null,
			signedLocation: typeof row.signedLocation === "string" ? row.signedLocation : null,
		}
	})
}
