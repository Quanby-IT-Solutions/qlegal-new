import {
	partySigningStatusLabel,
	signingPartyDisplayName,
	signingPartyRoleLabel,
	type SessionSigningMode,
} from "@repo/contracts"

/** One row from clientSigningDetails.parties. Legacy rows may still say `enp`. */
export type SigningPartyStatusInput = {
	name?: string | null
	role?: string | null
	firstName?: string | null
	middleName?: string | null
	lastName?: string | null
	suffix?: string | null
	signedAt?: string | null
	signedLocation?: string | null
	signingStatus?: string | null
}

/** Calendar date for a client-supplied signedAt, stable across time zones. */
export function formatSigningPartyDate(value: string): string {
	const trimmed = value.trim()
	const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed)
	if (dateOnly) {
		const year = Number(dateOnly[1])
		const month = Number(dateOnly[2])
		const day = Number(dateOnly[3])
		return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-PH", {
			dateStyle: "medium",
			timeZone: "UTC",
		})
	}
	const date = new Date(trimmed)
	if (Number.isNaN(date.getTime())) return trimmed
	return date.toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "UTC" })
}

/** @deprecated Use {@link formatSigningPartyDate}. */
export const formatQuoteSigningPartyDate = formatSigningPartyDate

export { partySigningStatusLabel }

export function signingPartyHasStatus(parties: readonly SigningPartyStatusInput[]): boolean {
	return parties.some(party => partySigningStatusLabel(party.signingStatus) !== null)
}

/**
 * Name, role, and — for someone who already signed — place and date.
 * A party who will sign during the session keeps the place only when one was stored.
 */
export function signingPartyStatusLine(
	party: SigningPartyStatusInput,
	index: number,
	signingMode: SessionSigningMode
): string {
	const place = party.signedLocation?.trim() ?? ""
	const parts = [signingPartyDisplayName(party), signingPartyRoleLabel(party.role, index)]
	if (place) parts.push(place)
	const signedAt = party.signedAt?.trim() ?? ""
	const showDate =
		signedAt.length > 0 &&
		party.signingStatus !== "to_sign" &&
		(signingMode === "pre_signed" || party.signingStatus === "pre_signed")
	if (showDate) parts.push(formatSigningPartyDate(signedAt))
	return parts.join(" — ")
}

/** Review file fields the ENP Review dialog needs for the per-party signing status list. */
export type EnpReviewSigningFile = {
	clientSigningDetails?: { parties: readonly SigningPartyStatusInput[] } | null
	clientSigningMode?: SessionSigningMode | null
	signingMode?: SessionSigningMode | null
}

/** Per-party signing fields for the ENP Review dialog target, from a review file. */
export function enpReviewSigningFields(
	file: EnpReviewSigningFile | null | undefined,
	requestSigningMode?: SessionSigningMode | null
): { signingParties: readonly SigningPartyStatusInput[]; signingMode: SessionSigningMode } {
	return {
		signingParties: file?.clientSigningDetails?.parties ?? [],
		signingMode: file?.clientSigningMode ?? file?.signingMode ?? requestSigningMode ?? "live",
	}
}
