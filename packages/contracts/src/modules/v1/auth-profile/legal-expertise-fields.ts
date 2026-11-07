/**
 * The fields of legal expertise a client picks from when asking for a consultation.
 *
 * Grouped, deliberately. `LEGAL_SPECIALIZATION_PRESETS` is the lawyer's own vocabulary —
 * sixteen named practice areas they tick on their profile — and a client with a problem
 * does not know whether it is Civil, Commercial or Property law. These ten are the same
 * ground in the words someone describing a concern would reach for, and the two free-text
 * entries catch what the list does not: a client is never forced to misfile their own
 * problem to get past this screen.
 *
 * Stored as plain strings beside the lawyer's specializations, which have always allowed
 * entries outside the preset list for the same reason.
 */
export const LEGAL_EXPERTISE_FIELDS = [
	"Civil & Family Law",
	"Corporate & Commercial Law",
	"Criminal Law",
	"Labor & Employment Law",
	"Real Estate & Construction",
	"Taxation & Regulatory Compliance",
	"Government & Administrative Law",
	"Immigration & Nationality",
	"Intellectual Property & Creative Industries",
	"Special Legal Services",
] as const

export type LegalExpertiseField = (typeof LEGAL_EXPERTISE_FIELDS)[number]

/** Free-text rows under the list, each stored as its own entry. */
export const LEGAL_EXPERTISE_OTHER_LABELS = {
	practiceAreas: "Other Practice Areas",
	expertise: "Other Area of Practice",
} as const

/**
 * Fields a client can no longer pick for a consultation, even when a lawyer's profile still
 * lists them. Trimmed, then compared case-insensitively. Bookings that already carry one of
 * these values are untouched — they are plain strings and still display.
 *
 * "Area of education" is QUA-308 / FEAT-017. "test" is QUA-376 / BUG-027, a lawyer-entered
 * placeholder rather than a practice area.
 */
export const LEGAL_EXPERTISE_RETIRED_FIELDS = ["Area of education", "test"] as const

export function isRetiredLegalExpertiseField(field: string): boolean {
	const normalized = field.trim().toLowerCase()
	return LEGAL_EXPERTISE_RETIRED_FIELDS.some(retired => retired.toLowerCase() === normalized)
}
