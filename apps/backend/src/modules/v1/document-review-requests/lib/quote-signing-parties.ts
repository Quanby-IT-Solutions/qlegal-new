import { ORPCError } from "@orpc/server"

import {
	applyQuoteSigningParties,
	QUOTE_SIGNING_PARTIES_NEED_SIGNER_MESSAGE,
	signingDetailsAwaitNotarySigners,
	signingPartyCount,
	type DocumentSigningDetails,
	type QuoteSigningPartyInput,
} from "@repo/contracts"

/** The client gave only the number of signers; the ENP has to name them on the quote. */
export const QUOTE_SIGNING_PARTIES_AWAIT_NOTARY_MESSAGE =
	"Add each signer's name and email for this document before sending the quote."

/**
 * Send quote: the signers stored on the document after the ENP's changes.
 *
 * Without `signingParties` the client's list is kept as it is (older dialogs and
 * unchanged quotes), unless the client gave only the number of signers: then the ENP
 * must send the signers. Consultations have no signers, so the field is ignored there.
 * The result is written to `document_review_request_files.client_signing_details`, the
 * same record the REN room, IEN signing and the party invites already read.
 */
export function resolveQuoteLineSigningParties(input: {
	stored: DocumentSigningDetails | null
	signingParties: ReadonlyArray<QuoteSigningPartyInput> | undefined
	signingMode: "live" | "pre_signed"
	clientEmail: string | null
	sessionMode: string | null
	isConsultation: boolean
}): DocumentSigningDetails | null {
	if (input.isConsultation) return input.stored
	if (!input.signingParties || input.signingParties.length === 0) {
		// Client upload with only a number of signers: the ENP must list them.
		if (signingDetailsAwaitNotarySigners(input.stored)) {
			throw new ORPCError("BAD_REQUEST", { message: QUOTE_SIGNING_PARTIES_AWAIT_NOTARY_MESSAGE })
		}
		return input.stored
	}
	const result = applyQuoteSigningParties(input.stored, input.signingParties, {
		signingMode: input.signingMode,
		clientEmail: input.clientEmail,
		sessionMode: input.sessionMode,
	})
	if (!result.ok) throw new ORPCError("BAD_REQUEST", { message: result.message })
	return result.details
}

/**
 * A document that is signed during the session needs at least one signer. A requester-only
 * uploader does not count. Older rows without a signer list sign as the booking client.
 */
export function assertQuoteLineHasSigner(
	details: DocumentSigningDetails | null,
	signingMode: "live" | "pre_signed"
): void {
	if (!details || signingMode !== "live") return
	if (signingPartyCount(details.parties) < 1) {
		throw new ORPCError("BAD_REQUEST", { message: QUOTE_SIGNING_PARTIES_NEED_SIGNER_MESSAGE })
	}
}
