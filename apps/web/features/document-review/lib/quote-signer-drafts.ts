import {
	normalizeWitnessEmail,
	QUOTE_SIGNING_PARTIES_MAX,
	signingPartyDisplayName,
	signingDetailsAwaitNotarySigners,
	signingPartyLegalNameError,
	storedSigningPartyRole,
	type DocumentSigningDetails,
	type DocumentSigningPartyDetail,
	type QuotePartySigningStatusUpdate,
	type QuoteSigningPartyInput,
	type SigningPartyRole,
} from "@repo/contracts"

/**
 * Send quote page: one signer row the ENP can edit for a document.
 *
 * Rows start from the signers the client entered at upload. The first row is always the
 * uploader; their name comes from their verified profile and "I'm one of the signers" is
 * theirs to choose, so the ENP cannot edit or remove that row.
 */
export interface QuoteSignerDraft {
	/** Stable React key. */
	key: string
	/** The client's party this row came from; null for a signer the ENP added. */
	sourcePartyIndex: number | null
	isUploader: boolean
	/** The uploader ticked off "I'm one of the signers": shown, but not a signer. */
	requesterOnly: boolean
	name: string
	email: string
	role: SigningPartyRole
	signingStatus: "pre_signed" | "to_sign" | null
	signedAt: string | null
	signedLocation: string | null
	/**
	 * A blank row for one of the signers the client counted at upload without naming them.
	 * The ENP fills in the name and email (asking the client in the chat if needed).
	 */
	fromClientCount?: boolean
}

let quoteSignerKeySeq = 0
function nextQuoteSignerKey(): string {
	quoteSignerKeySeq += 1
	return `quote-signer-${quoteSignerKeySeq}`
}

/** A blank signer the ENP adds. They sign during the session. */
export function createQuoteSignerDraft(): QuoteSignerDraft {
	return {
		key: nextQuoteSignerKey(),
		sourcePartyIndex: null,
		isUploader: false,
		requesterOnly: false,
		name: "",
		email: "",
		role: "client",
		signingStatus: "to_sign",
		signedAt: null,
		signedLocation: null,
	}
}

/**
 * Rows for the Send quote page from the client's upload. Older uploads without a signer
 * list start with the booking client as the only signer.
 *
 * When the client gave only the number of signers (`clientPartyCount`), the uploader row
 * comes first (Signer 1 when they sign, or shown as not a signer) and a blank row is added
 * for every other signer, so the ENP fills in each name and email (asking the client in
 * the chat on this page).
 */
export function seedQuoteSignerDrafts(
	details:
		| Pick<DocumentSigningDetails, "parties" | "clientPartyCount" | "signersPendingNotary">
		| null
		| undefined,
	client: { name?: string | null; email?: string | null }
): QuoteSignerDraft[] {
	const clientName = client.name?.trim() ?? ""
	const parties = details?.parties ?? []
	if (parties.length === 0) {
		return [
			{
				...createQuoteSignerDraft(),
				isUploader: true,
				name: clientName,
				email: client.email?.trim() ?? "",
			},
		]
	}
	const seeded: QuoteSignerDraft[] = parties.map((party, index) => ({
		key: nextQuoteSignerKey(),
		sourcePartyIndex: index,
		isUploader: index === 0,
		requesterOnly: index === 0 && Boolean(party.requesterOnly),
		name: signingPartyDisplayName(party) || (index === 0 ? clientName : ""),
		email: index === 0 ? (party.email?.trim() ?? client.email?.trim() ?? "") : (party.email ?? ""),
		role: storedSigningPartyRole(party.role),
		signingStatus:
			party.signingStatus === "pre_signed" || party.signingStatus === "to_sign"
				? party.signingStatus
				: null,
		signedAt: party.signedAt ?? null,
		signedLocation: party.signedLocation ?? null,
	}))
	if (!signingDetailsAwaitNotarySigners(details)) return seeded
	const missing = Math.min(
		QUOTE_SIGNING_PARTIES_MAX - seeded.length,
		(details?.clientPartyCount ?? 0) - quoteSignerCount(seeded)
	)
	return missing > 0
		? [
				...seeded,
				...Array.from({ length: missing }, () => ({
					...createQuoteSignerDraft(),
					fromClientCount: true,
				})),
			]
		: seeded
}

/**
 * Blank signer rows the ENP still has to fill in: the client gave only the number of
 * signers. The quote must then send the signer list even when no row was edited.
 */
export function quoteSignersAwaitNotary(seeded: readonly QuoteSignerDraft[]): boolean {
	return seeded.some(signer => signer.fromClientCount === true)
}

/**
 * The number a row is shown with. A requester-only uploader is not a signer, so the first
 * real signer is always "Signer 1". Null for that uploader row.
 */
export function quoteSignerDisplayNumber(
	signers: readonly QuoteSignerDraft[],
	index: number
): number | null {
	const signer = signers[index]
	if (!signer) return null
	if (signer.isUploader && signer.requesterOnly) return null
	const skipped = signers[0]?.isUploader && signers[0]?.requesterOnly && index > 0 ? 1 : 0
	return index + 1 - skipped
}

/** The signer list goes out with the quote when the ENP changed it or still has to fill it in. */
export function quoteSignersMustBeSent(
	signers: readonly QuoteSignerDraft[],
	seeded: readonly QuoteSignerDraft[],
	/** The stored details still carry `signersPendingNotary`: the ENP's list must confirm it. */
	pendingNotary = false
): boolean {
	return pendingNotary || quoteSignersAwaitNotary(seeded) || quoteSignersChanged(signers, seeded)
}

/** Same shape as stored parties, for the existing party list, seat and status helpers. */
export function quoteSignersAsParties(
	signers: readonly QuoteSignerDraft[]
): DocumentSigningPartyDetail[] {
	return signers.map((signer, index) => ({
		partyIndex: index,
		name: signer.name.trim(),
		email: signer.email.trim() || null,
		...(index > 0 ? { role: signer.role } : {}),
		...(index === 0 && signer.requesterOnly ? { requesterOnly: true } : {}),
		signingStatus: signer.signingStatus,
		signedAt: signer.signedAt,
		signedLocation: signer.signedLocation,
	}))
}

/** Signers on the document: every row except a requester-only uploader. */
export function quoteSignerCount(signers: readonly QuoteSignerDraft[]): number {
	return signers.filter(signer => !(signer.isUploader && signer.requesterOnly)).length
}

/** True when the ENP changed the list the client entered (names, emails, roles or rows). */
export function quoteSignersChanged(
	signers: readonly QuoteSignerDraft[],
	seeded: readonly QuoteSignerDraft[]
): boolean {
	if (signers.length !== seeded.length) return true
	return signers.some((signer, index) => {
		const before = seeded[index]
		return (
			!before ||
			signer.sourcePartyIndex !== before.sourcePartyIndex ||
			signer.name.trim() !== before.name.trim() ||
			signer.email.trim().toLowerCase() !== before.email.trim().toLowerCase() ||
			(index > 0 && signer.role !== before.role)
		)
	})
}

/** The `signingParties` sent with a quote line. */
export function quoteSigningPartiesPayload(
	signers: readonly QuoteSignerDraft[]
): QuoteSigningPartyInput[] {
	return signers.map((signer, index) => ({
		sourcePartyIndex: signer.sourcePartyIndex,
		name: signer.name.trim().replace(/\s+/g, " "),
		...(index > 0 ? { email: signer.email.trim().toLowerCase() || null, role: signer.role } : {}),
	}))
}

/** First problem with the signer list, in the same words the server uses. Null when valid. */
export function quoteSignersError(
	signers: readonly QuoteSignerDraft[],
	options: { clientEmail?: string | null } = {}
): string | null {
	if (quoteSignerCount(signers) < 1) return "Add at least one signer for this document."
	if (signers.length > QUOTE_SIGNING_PARTIES_MAX) {
		return `List at most ${QUOTE_SIGNING_PARTIES_MAX} signers.`
	}
	const reserved = options.clientEmail?.trim().toLowerCase() ?? ""
	const seen = new Set<string>()
	for (const [index, signer] of signers.entries()) {
		const label = `Signer ${quoteSignerDisplayNumber(signers, index) ?? index + 1}`
		if (index === 0) {
			if (!signer.name.trim()) return `${label}: enter the full name.`
			continue
		}
		const nameError = signingPartyLegalNameError({ name: signer.name })
		if (nameError) return `${label}: ${nameError}`
		const raw = signer.email.trim().toLowerCase()
		if (!raw) return `${label}: enter their email address.`
		const email = normalizeWitnessEmail(raw)
		if (!email) return `${label}: enter a valid email address.`
		if (reserved && email === reserved) {
			return `${label}: use the signer's own email, not the client's.`
		}
		if (seen.has(email)) return `${label}: that email is already used for another signer.`
		seen.add(email)
	}
	return null
}

/**
 * Per-party Pre-signed / Unsigned overrides follow their rows when the ENP adds or removes
 * signers. New rows sign during the session; a requester-only uploader keeps a null slot.
 * No overrides (the common case) stays no overrides.
 */
export function realignQuotePartySigningStatuses(
	previous: readonly QuoteSignerDraft[],
	statuses: readonly QuotePartySigningStatusUpdate[],
	next: readonly QuoteSignerDraft[]
): QuotePartySigningStatusUpdate[] {
	if (statuses.length === 0) return []
	const byKey = new Map(previous.map((signer, index) => [signer.key, statuses[index]]))
	return next.map(signer => {
		if (signer.isUploader && signer.requesterOnly) {
			return { signingStatus: null, signedAt: null, signedLocation: null }
		}
		return (
			byKey.get(signer.key) ?? { signingStatus: "to_sign", signedAt: null, signedLocation: null }
		)
	})
}
