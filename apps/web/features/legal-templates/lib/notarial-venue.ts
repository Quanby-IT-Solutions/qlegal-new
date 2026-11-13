import { brand } from "@/core/brand/brand"

import type { NotarizationType } from "../types"

export const NOTARIZATION_TYPES: Array<{ value: NotarizationType; short: string; long: string }> = [
	{ value: "ren", short: "REN", long: "Remote Electronic Notarization" },
	{ value: "ien", short: "IEN", long: "In-person Electronic Notarization" },
]

/** The Electronic Notarial Facility a remote notarization is executed at. */
export const ENF_NAME = brand.notarialFacility
export const ENF_DESCRIPTION = "an accredited Electronic Notarial Facility"
/** Follows the stated place of an in-person electronic notarization. */
export const ENF_SUFFIX = `through ${ENF_NAME}, an Electronic Notarial Facility`

export function asNotarizationType(value: unknown): NotarizationType {
	return value === "ien" ? "ien" : "ren"
}

/** "Legazpi City" → "Legazpi City, Philippines"; leaves a place that already names the country. */
export function withCountry(place: string): string {
	const trimmed = place.trim()
	if (!trimmed) return "_____________, Philippines"
	return /\bphilippines\.?$/i.test(trimmed) ? trimmed.replace(/\.$/, "") : `${trimmed}, Philippines`
}

/**
 * Where a deed says it "is made and executed":
 * REN — "at Notario.PH by QLegal, an accredited Electronic Notarial Facility"
 * IEN — "in Legazpi City, Philippines"
 */
export function executionVenue(type: NotarizationType, place: string): string {
	return type === "ren" ? `at ${ENF_NAME}, ${ENF_DESCRIPTION}` : `in ${withCountry(place)}`
}

/**
 * Where the deed says it was signed, after "at":
 * REN — "Notario.PH by QLegal, an accredited Electronic Notarial Facility"
 * IEN — "Legazpi City, Philippines, through Notario.PH by QLegal, an Electronic Notarial Facility"
 */
export function notarialVenue(type: NotarizationType, place: string): string {
	return type === "ren" ? `${ENF_NAME}, ${ENF_DESCRIPTION}` : `${withCountry(place)}, ${ENF_SUFFIX}`
}
