import type { Appointment } from "@repo/contracts"

export type NotarizationType = Appointment["notarizationType"]
export type NotarialCategory = "act" | "request"

/** Classic notarial acts performed in session. */
export const NOTARIAL_ACT_TYPE_OPTIONS = [
	{ value: "acknowledgment" as const, label: "Acknowledgment" },
	{ value: "jurat" as const, label: "Jurat" },
	{ value: "oath_affirmation" as const, label: "Oath / Affirmation" },
	{ value: "signature_witnessing" as const, label: "Signature Witnessing" },
]

/**
 * Notarial requests (inspection / reproduction). Kept only to label existing records: new ones
 * start from the notarized record on Notarized, like a Certified True Copy (RON-127, RON-143).
 * Create transaction, upload for client, quotes and QuickSign offer only the notarial acts.
 */
export const NOTARIAL_REQUEST_TYPE_OPTIONS = [
	{ value: "inspection_request" as const, label: "Inspection Request" },
	{ value: "reproduction_request" as const, label: "Reproduction Request" },
]

// Existing CTC reviews still read as a request, though a new one is never offered here.
const REQUEST_VALUES = new Set<string>([
	"copy_certification",
	...NOTARIAL_REQUEST_TYPE_OPTIONS.map(o => o.value),
])

export function notarialCategoryForType(type: string | null | undefined): NotarialCategory {
	if (type && REQUEST_VALUES.has(type)) return "request"
	return "act"
}

export function optionsForNotarialCategory(category: NotarialCategory) {
	return category === "request" ? NOTARIAL_REQUEST_TYPE_OPTIONS : NOTARIAL_ACT_TYPE_OPTIONS
}

export function defaultTypeForNotarialCategory(category: NotarialCategory): NotarizationType {
	return category === "request" ? "inspection_request" : "acknowledgment"
}

/** Jurat must be unsigned (live) — pre-signed is not offered. Document type alone never gates this. */
export function signingModesAllowedForNotarialAct(
	type: string | null | undefined
): Array<"live" | "pre_signed"> {
	if (type === "jurat") return ["live"]
	return ["live", "pre_signed"]
}
