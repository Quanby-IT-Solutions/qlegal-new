export const CONFIRM_SIGNERS_BEFORE_PLOT_MESSAGE =
	"Add or confirm signers first, then plot signature fields."

export type ReviewUploadParty = {
	partyIndex?: number
	name?: string | null
	firstName?: string | null
	lastName?: string | null
	email?: string | null
	role?: string | null
	signingStatus?: "pre_signed" | "to_sign" | null
	signedAt?: string | null
	signedLocation?: string | null
}

export type QuicksignPlotGuest = {
	email: string
	firstName: string
	lastName: string
	role?: string
	signingStatus?: "pre_signed" | "to_sign" | null
	signedAt?: Date | string | null
}

export type DoconchainPlotParticipantPayload = {
	email: string
	firstName: string
	lastName: string
	signerRole: "Signer" | "Viewer"
	sequence: 1
	/** Quanby signing order among live Signers (1..n). Viewers have no turn. */
	signingOrder: number | null
}

export function normalizePlotEmail(value: string | null | undefined): string {
	return value?.trim().toLowerCase() ?? ""
}

/** Local copy of the contracts helper so Jest mocks of `@repo/contracts` cannot break plot sync. */
function isStaleAllUnsignedUnderPreSignedMode(details: unknown): boolean {
	if (!details || typeof details !== "object" || Array.isArray(details)) return false
	const record = details as { mode?: unknown; parties?: unknown }
	if (
		record.mode !== "pre_signed" ||
		!Array.isArray(record.parties) ||
		record.parties.length === 0
	) {
		return false
	}
	return record.parties.every(party => {
		if (!party || typeof party !== "object" || Array.isArray(party)) return false
		const status = (party as { signingStatus?: unknown }).signingStatus
		return status === "to_sign" || status === null || status === undefined
	})
}

export function isUploadPartyToSign(
	party: Pick<ReviewUploadParty, "signingStatus">,
	signingMode: "live" | "pre_signed"
): boolean {
	if (party.signingStatus === "to_sign") return true
	if (party.signingStatus === "pre_signed") return false
	return signingMode !== "pre_signed"
}

/**
 * On a pre_signed IEN document, a checked party who uploaded as already signed
 * is always a DocOnChain Viewer. A checked non-presigned party is a Signer.
 * After Add Signers is saved, `signedAt` records that split (null = Signer,
 * set = Viewer), but an upload `pre_signed` tag must never become a Signer
 * and an upload `to_sign` tag must stay a Signer even after the party later
 * signs on DocOnChain (`signedAt` is then the live completion time).
 * Live IEN guests are always Signers. Unchecked parties are omitted by the
 * caller and are not in this roster.
 */
export function plotDoconchainRoleForGuest(args: {
	preSignedDocument: boolean
	signingStatus?: "pre_signed" | "to_sign" | null
	signedAt?: Date | string | null
	hasReviewDetails?: boolean
	signersConfirmed?: boolean
}): "Signer" | "Viewer" {
	if (!args.preSignedDocument) return "Signer"
	if (args.signingStatus === "pre_signed") return "Viewer"
	if (args.signingStatus === "to_sign") return "Signer"
	if (args.signersConfirmed) return args.signedAt ? "Viewer" : "Signer"
	if (args.signedAt) return "Viewer"
	// Upload details present but this guest has no status: treat as still needing to sign.
	// No review details: keep the legacy pre-signed default (Viewer).
	return args.hasReviewDetails ? "Signer" : "Viewer"
}

export function shouldGateQuicksignGeneratePlotLink(args: {
	signingMode: "live" | "pre_signed" | null | undefined
	signersConfirmedAt: Date | string | null | undefined
	uploadPartyCount: number
}): boolean {
	if (args.signingMode !== "pre_signed") return false
	if (args.uploadPartyCount <= 0) return false
	return !args.signersConfirmedAt
}

export function annotateGuestsWithReviewSigningStatus<
	T extends { email: string; signedAt?: Date | string | null },
>(
	guests: T[],
	args: {
		parties: ReviewUploadParty[]
		party0Email?: string | null
		signingMode: "live" | "pre_signed"
	}
): Array<T & { signingStatus: "pre_signed" | "to_sign" | null }> {
	const statusByEmail = new Map<string, "pre_signed" | "to_sign" | null>()
	for (const party of args.parties) {
		const email =
			normalizePlotEmail(party.email) ||
			(party.partyIndex === 0 ? normalizePlotEmail(args.party0Email) : "")
		if (!email || statusByEmail.has(email)) continue
		const status =
			party.signingStatus === "to_sign" || party.signingStatus === "pre_signed"
				? party.signingStatus
				: null
		statusByEmail.set(email, status)
	}
	return guests.map(guest => ({
		...guest,
		signingStatus: statusByEmail.get(normalizePlotEmail(guest.email)) ?? null,
	}))
}

/**
 * Build the DocOnChain plot roster. Mirrors REN `syncDoconchainPlotSigners`:
 * live `to_sign` parties are Signers (Quanby order first), selected presigned
 * parties are Viewers with no turn, ENP is a Signer and signs last. All DC
 * sequences are 1 so DocOnChain does not show "Next Group".
 */
export function buildQuicksignDoconchainPlotPayload(args: {
	guests: QuicksignPlotGuest[]
	enp: { email: string; firstName: string; lastName: string }
	preSignedDocument: boolean
	reviewDetails?: unknown
	signersConfirmed?: boolean
}): {
	signers: DoconchainPlotParticipantPayload[]
	viewers: DoconchainPlotParticipantPayload[]
	enp: DoconchainPlotParticipantPayload
	orderedLiveEmails: string[]
} {
	const staleAllUnsigned =
		args.preSignedDocument && isStaleAllUnsignedUnderPreSignedMode(args.reviewDetails)
	const signers: DoconchainPlotParticipantPayload[] = []
	const viewers: DoconchainPlotParticipantPayload[] = []
	for (const guest of args.guests) {
		const email = normalizePlotEmail(guest.email)
		if (!email) continue
		const role = staleAllUnsigned
			? "Viewer"
			: plotDoconchainRoleForGuest({
					preSignedDocument: args.preSignedDocument,
					signingStatus: guest.signingStatus,
					signedAt: guest.signedAt,
					hasReviewDetails: args.reviewDetails !== null && args.reviewDetails !== undefined,
					signersConfirmed: args.signersConfirmed,
				})
		const row: DoconchainPlotParticipantPayload = {
			email: guest.email,
			firstName: guest.firstName,
			lastName: guest.lastName,
			signerRole: role,
			sequence: 1,
			signingOrder: null,
		}
		if (role === "Viewer") viewers.push(row)
		else signers.push(row)
	}
	let order = 0
	for (const signer of signers) {
		order += 1
		signer.signingOrder = order
	}
	const enp: DoconchainPlotParticipantPayload = {
		email: args.enp.email,
		firstName: args.enp.firstName,
		lastName: args.enp.lastName,
		signerRole: "Signer",
		sequence: 1,
		signingOrder: signers.length + 1,
	}
	return {
		signers,
		viewers,
		enp,
		orderedLiveEmails: signers.map(signer => normalizePlotEmail(signer.email)),
	}
}

export function reviewPartiesFromDetails(details: unknown): ReviewUploadParty[] {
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

export function resolveReviewPartyEmail(
	party: ReviewUploadParty,
	party0Email?: string | null
): string {
	const own = normalizePlotEmail(party.email)
	if (own) return own
	if (party.partyIndex === 0) return normalizePlotEmail(party0Email)
	return ""
}

export function splitPlotSignerName(party: ReviewUploadParty): {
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

export type PlannedReviewSigner = {
	firstName: string
	lastName: string
	email: string
	role: "principal" | "witness"
}

export function planReviewDocumentSigners(args: {
	selectedToSignEmails: string[]
	presignedViewers: { email: string }[]
	uploadParties: ReviewUploadParty[]
	party0Email?: string | null
	enpEmail?: string | null
	signingMode?: "live" | "pre_signed"
}):
	| { ok: true; toSign: PlannedReviewSigner[]; viewers: PlannedReviewSigner[] }
	| { ok: false; error: string } {
	const enpEmail = normalizePlotEmail(args.enpEmail)
	const partiesByEmail = new Map<string, ReviewUploadParty>()
	for (const party of args.uploadParties) {
		const email = resolveReviewPartyEmail(party, args.party0Email)
		if (!email || partiesByEmail.has(email)) continue
		partiesByEmail.set(email, party)
	}

	const toSign: PlannedReviewSigner[] = []
	const viewers: PlannedReviewSigner[] = []
	const seen = new Set<string>()
	for (const raw of args.selectedToSignEmails) {
		const email = normalizePlotEmail(raw)
		if (!email || seen.has(email)) continue
		if (enpEmail && email === enpEmail) {
			return {
				ok: false,
				error: "The notary is already included and cannot be added as a party signer.",
			}
		}
		const party = partiesByEmail.get(email)
		if (!party) {
			return { ok: false, error: "Each selected signer must be one of the uploaded parties." }
		}
		seen.add(email)
		const names = splitPlotSignerName(party)
		const role: "principal" | "witness" =
			party.partyIndex === 0 || party.role === "client"
				? "principal"
				: party.role === "witness"
					? "witness"
					: "principal"
		// IEN pre_signed: a checked presigned party is a Viewer, never a Signer.
		if (args.signingMode === "pre_signed" && party.signingStatus === "pre_signed") {
			viewers.push({ ...names, email, role })
		} else {
			toSign.push({ ...names, email, role })
		}
	}

	for (const raw of args.presignedViewers) {
		const email = normalizePlotEmail(raw.email)
		if (!email || seen.has(email)) continue
		if (enpEmail && email === enpEmail) {
			return {
				ok: false,
				error: "The notary is already included and cannot be added as a party signer.",
			}
		}
		const party = partiesByEmail.get(email)
		if (!party) {
			return { ok: false, error: "Each selected viewer must be one of the uploaded parties." }
		}
		seen.add(email)
		const names = splitPlotSignerName(party)
		const role: "principal" | "witness" =
			party.partyIndex === 0 || party.role === "client"
				? "principal"
				: party.role === "witness"
					? "witness"
					: "principal"
		viewers.push({ ...names, email, role })
	}

	// Always include every upload party already marked pre_signed as a Viewer — Add Signers
	// only chooses who still signs in session.
	if (args.signingMode === "pre_signed") {
		for (const [email, party] of partiesByEmail) {
			if (seen.has(email)) continue
			if (enpEmail && email === enpEmail) continue
			if (party.signingStatus !== "pre_signed") continue
			seen.add(email)
			const names = splitPlotSignerName(party)
			const role: "principal" | "witness" =
				party.partyIndex === 0 || party.role === "client"
					? "principal"
					: party.role === "witness"
						? "witness"
						: "principal"
			viewers.push({ ...names, email, role })
		}
	}

	return { ok: true, toSign, viewers }
}
