import { NOTARIAL_BOOK_PARTIES_IN_PHILIPPINES } from "./party-identity-evidence.js"

/** What every notarial book surface knows about where the parties were. All parts are optional. */
export type NotarialBookLocationInput = {
	/** Lobby geolocation (`session_location_verify` audit), reverse-geocoded. */
	notarizationLocation?: string | null
	/** `appointments.location`: the place the client gave. */
	appointmentLocation?: string | null
	/**
	 * A location the caller already holds for the act, for example the web row's `location`.
	 * Book and page text, the empty dash and the book's own statement are not places.
	 */
	listedLocation?: string | null
	/** Places the client entered for each signer on a pre-signed document. */
	partySigningLocations?: readonly string[] | null
}

const ABROAD = /embassy|consular|honorary consul|extraterritorial/i

function usableListedLocation(value: string | null | undefined): string | null {
	const listed = value?.trim() ?? ""
	if (!listed || listed === "—" || listed === "-") return null
	if (listed.startsWith("Book ")) return null
	if (listed === NOTARIAL_BOOK_PARTIES_IN_PHILIPPINES) return null
	return listed
}

function joinedPartyPlaces(places: readonly string[] | null | undefined): string | null {
	const seen = new Set<string>()
	const kept: string[] = []
	for (const raw of places ?? []) {
		const place = raw.trim()
		if (!place || seen.has(place)) continue
		seen.add(place)
		kept.push(place)
	}
	return kept.length > 0 ? kept.join("; ") : null
}

/**
 * The one place the notarial book names for where the parties were (QUA-622). The registry detail,
 * the book PDF, the print view and the CSV all read it, so they cannot disagree. In order:
 * the lobby geolocation, the appointment's own location, a location the caller already holds, and
 * the places the client entered for the signers. Null when none was recorded.
 */
export function resolveNotarialBookPlace(input: NotarialBookLocationInput): string | null {
	return (
		input.notarizationLocation?.trim() ||
		input.appointmentLocation?.trim() ||
		usableListedLocation(input.listedLocation) ||
		joinedPartyPlaces(input.partySigningLocations) ||
		null
	)
}

/** The detail page's value: the place, or the book's own statement when none was recorded. */
export function notarialBookLocationLabel(input: NotarialBookLocationInput): string {
	return resolveNotarialBookPlace(input) ?? NOTARIAL_BOOK_PARTIES_IN_PHILIPPINES
}

/**
 * The location lines of a book row, in order. "Party is abroad (…)" for an embassy or consulate;
 * otherwise the statement and, when a place is known, the place.
 */
export function notarialBookLocationLines(input: NotarialBookLocationInput): string[] {
	const place = resolveNotarialBookPlace(input)
	if (place && ABROAD.test(place)) return [`Party is abroad (${place})`]
	return place
		? [NOTARIAL_BOOK_PARTIES_IN_PHILIPPINES, place]
		: [NOTARIAL_BOOK_PARTIES_IN_PHILIPPINES]
}
