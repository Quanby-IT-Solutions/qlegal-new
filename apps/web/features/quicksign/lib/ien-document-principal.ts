import type { DocumentSigningPartyDetail } from "@repo/contracts"

import type { SignerPayload } from "./fixtures"

function splitName(name: string): { firstName: string; lastName: string } {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	return { firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") }
}

function hasIdentity(payload: SignerPayload | null | undefined): payload is SignerPayload {
	return Boolean(payload && (payload.email.trim() || payload.firstName.trim()))
}

/**
 * The principal to name on one IEN document card.
 *
 * The session-level signer (`fallback`) is the resumed project's first principal, the same for
 * every card, so a pre-signed document whose declared principal is someone else showed the
 * live document's principal. Prefer what belongs to this document: the appointment's principal
 * signer, then the document's QSign principal signatory, then the principal the client declared
 * on this document's upload (party 0), and only then the session signer.
 */
export function resolveIenDocumentPrincipal(args: {
	meetingPrincipal?: { email?: string | null; displayName?: string | null } | null
	projectPrincipal?: SignerPayload | null
	reviewParties?: readonly DocumentSigningPartyDetail[]
	fallback: SignerPayload
}): SignerPayload {
	const meeting = args.meetingPrincipal
	if (meeting && (meeting.email?.trim() || meeting.displayName?.trim())) {
		return { email: meeting.email?.trim() ?? "", ...splitName(meeting.displayName ?? "") }
	}
	if (hasIdentity(args.projectPrincipal)) return args.projectPrincipal
	const parties = args.reviewParties ?? []
	const declared = parties.find(party => party.partyIndex === 0)
	if (declared) {
		const first = declared.firstName?.trim()
		const last = declared.lastName?.trim()
		const name =
			first || last ? { firstName: first ?? "", lastName: last ?? "" } : splitName(declared.name)
		return { email: declared.email?.trim() ?? "", ...name }
	}
	return args.fallback
}
