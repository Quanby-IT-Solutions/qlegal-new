import {
	documentNotarizationModeLabel,
	partySigningStatusLabel,
	signingPartyDisplayName,
	signingPartyRoleLabel,
	type SessionSigningMode,
} from "@repo/contracts"

import { formatSigningPartyDate, type SigningPartyStatusInput } from "./signing-party-status"

/** Initials from a display name, skipping Jr/Sr and Roman-numeral suffixes. */
export function reviewFileSignerInitials(name: string): string {
	const skip = /^(jr|sr|ii|iii|iv|v|vi)\.?$/i
	const parts = name
		.trim()
		.split(/\s+/)
		.filter(part => part.length > 0 && !skip.test(part))
	if (parts.length === 0) return "?"
	const first = parts[0]?.[0] ?? "?"
	const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : (parts[0]?.[1] ?? "")
	return (first + last).toUpperCase()
}

export function reviewFileSignerDisplayName(party: SigningPartyStatusInput, index: number): string {
	const name = signingPartyDisplayName(party).trim()
	return name || `Signatory ${index + 1}`
}

export function isReviewFileSignerPreSigned(party: SigningPartyStatusInput): boolean {
	return party.signingStatus === "pre_signed"
}

/** How many parties already signed the uploaded PDF (`pre_signed`). */
export function countReviewFilePreSigned(parties: readonly SigningPartyStatusInput[]): {
	preSigned: number
	total: number
} {
	return {
		preSigned: parties.filter(isReviewFileSignerPreSigned).length,
		total: parties.length,
	}
}

/**
 * Role, optional signing place, and — when this party is pre-signed — the signing date.
 * Matches the facts previously joined into `signingPartyStatusLine`, with middots instead of em dashes.
 */
export function reviewFileSignerSecondaryLine(
	party: SigningPartyStatusInput,
	index: number,
	signingMode: SessionSigningMode
): string {
	const place = party.signedLocation?.trim() ?? ""
	const signedAt = party.signedAt?.trim() ?? ""
	const showDate =
		signedAt.length > 0 &&
		party.signingStatus !== "to_sign" &&
		(signingMode === "pre_signed" || party.signingStatus === "pre_signed")
	return [
		signingPartyRoleLabel(party.role, index),
		place,
		showDate ? formatSigningPartyDate(signedAt) : "",
	]
		.filter(Boolean)
		.join(" · ")
}

export function reviewFileSignerAppearanceLabel(party: SigningPartyStatusInput): string | null {
	return documentNotarizationModeLabel(party.appearanceMode)
}

export function reviewFileSignerStatusLabel(party: SigningPartyStatusInput): string | null {
	return partySigningStatusLabel(party.signingStatus)
}

export const REVIEW_FILE_VISIBLE_AVATARS = 6