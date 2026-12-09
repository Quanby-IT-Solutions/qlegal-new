import { isRequesterOnlyParty } from "@repo/contracts"

/**
 * Who's government ID the ENP should see beside a document preview.
 * When the uploader ticked "I'm not a signer" (party 0 requesterOnly), use the
 * first principal — from seated signature requests when present, else from the
 * party list (email match happens outside this pure helper).
 */
export type DocumentKycSubjectSource =
	| "booking_client"
	| "msr_principal"
	| "party_principal"
	| "unresolved"

export type DocumentKycMsrPrincipal = {
	signerUserId: string
	signingOrder: number
}

export type DocumentKycPartyHint = {
	/** 0-based index in client_signing_details.parties */
	index: number
	email: string | null
	name: string | null
}

export type ResolvedDocumentKycSubject = {
	/** Booking client or seated/party principal user id; null when only a name is known. */
	userId: string | null
	displayName: string
	source: DocumentKycSubjectSource
	/** Party email to look up when source is party_principal and userId is still null. */
	partyEmail: string | null
}

function partyEmail(party: unknown): string | null {
	if (!party || typeof party !== "object") return null
	const email = (party as { email?: unknown }).email
	if (typeof email !== "string") return null
	const trimmed = email.trim().toLowerCase()
	return trimmed.includes("@") ? trimmed : null
}

function partyName(party: unknown): string | null {
	if (!party || typeof party !== "object") return null
	const name = (party as { name?: unknown }).name
	if (typeof name !== "string") return null
	const trimmed = name.trim()
	return trimmed || null
}

/** Added parties: `client` is a principal seat; missing/`witness`/`enp` are not. */
function partyIsPrincipalSeat(party: unknown, index: number, requesterOnlyUploader: boolean): boolean {
	if (index === 0) return !requesterOnlyUploader
	if (!party || typeof party !== "object" || !("role" in party)) return false
	const role = (party as { role?: unknown }).role
	return role === "client" || role === "principal"
}

/**
 * Pure subject pick for document-scoped KYC preview.
 * Callers resolve `partyEmail` → userId when `userId` is null and source is party_principal.
 */
export function resolveDocumentKycSubject(args: {
	bookingClientUserId: string
	bookingClientDisplayName: string
	parties: readonly unknown[] | null | undefined
	/** Seated principals for this document, already sorted by signingOrder ascending. */
	msrPrincipals: readonly DocumentKycMsrPrincipal[]
}): ResolvedDocumentKycSubject {
	const bookingName = args.bookingClientDisplayName.trim() || "Client"
	const parties = args.parties ?? []
	const requesterOnly = isRequesterOnlyParty(parties[0])

	if (!requesterOnly) {
		return {
			userId: args.bookingClientUserId,
			displayName: bookingName,
			source: "booking_client",
			partyEmail: null,
		}
	}

	const firstMsr = args.msrPrincipals.find(r => r.signerUserId !== args.bookingClientUserId)
	if (firstMsr) {
		return {
			userId: firstMsr.signerUserId,
			displayName: bookingName, // replaced by caller with real display name when available
			source: "msr_principal",
			partyEmail: null,
		}
	}

	for (let i = 0; i < parties.length; i++) {
		const party = parties[i]
		if (!partyIsPrincipalSeat(party, i, true)) continue
		const email = partyEmail(party)
		const name = partyName(party) || "Signer"
		return {
			userId: null,
			displayName: name,
			source: "party_principal",
			partyEmail: email,
		}
	}

	return {
		userId: null,
		displayName: "Signer",
		source: "unresolved",
		partyEmail: null,
	}
}

/** Extract principal party hints (for tests / debugging). */
export function listPrincipalPartyHints(parties: readonly unknown[]): DocumentKycPartyHint[] {
	const requesterOnly = isRequesterOnlyParty(parties[0])
	const out: DocumentKycPartyHint[] = []
	parties.forEach((party, index) => {
		if (!partyIsPrincipalSeat(party, index, requesterOnly)) return
		out.push({
			index,
			email: partyEmail(party),
			name: partyName(party),
		})
	})
	return out
}
