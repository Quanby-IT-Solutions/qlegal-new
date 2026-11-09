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

/** Notarial requests (certified copy / inspection / reproduction). */
export const NOTARIAL_REQUEST_TYPE_OPTIONS = [
	{ value: "copy_certification" as const, label: "Certified True Copy" },
	{ value: "inspection_request" as const, label: "Inspection Request" },
	{ value: "reproduction_request" as const, label: "Reproduction Request" },
]

const REQUEST_VALUES = new Set<string>(NOTARIAL_REQUEST_TYPE_OPTIONS.map(o => o.value))

export function notarialCategoryForType(type: string | null | undefined): NotarialCategory {
	if (type && REQUEST_VALUES.has(type)) return "request"
	return "act"
}

export function optionsForNotarialCategory(category: NotarialCategory) {
	return category === "request" ? NOTARIAL_REQUEST_TYPE_OPTIONS : NOTARIAL_ACT_TYPE_OPTIONS
}

export function defaultTypeForNotarialCategory(category: NotarialCategory): NotarizationType {
	return category === "request" ? "copy_certification" : "acknowledgment"
}

/** Jurat must be unsigned (live) — pre-signed is not offered. Document type alone never gates this. */
export function signingModesAllowedForNotarialAct(
	type: string | null | undefined
): Array<"live" | "pre_signed"> {
	if (type === "jurat") return ["live"]
	return ["live", "pre_signed"]
}
