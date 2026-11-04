import type { Appointment } from "@repo/contracts"

type NotarizationType = Appointment["notarizationType"]

const ALL_ACTS: NotarizationType[] = [
	"acknowledgment",
	"jurat",
	"oath_affirmation",
	"signature_witnessing",
	"copy_certification",
	"inspection_request",
	"reproduction_request",
]

/**
 * Acts the ENP may quote — from `directorySpecializations`; empty profile list means all acts.
 * Signature witnessing is always included: Rules on eNotarization cover it alongside
 * acknowledgment, jurat, and oath/affirmation, even when older profiles omit it.
 */
export function resolveEnpNotarialActOptions(
	specializations: NotarizationType[] | null | undefined
): NotarizationType[] {
	if (!specializations?.length) return ALL_ACTS
	const allowed = new Set(specializations)
	allowed.add("signature_witnessing")
	const filtered = ALL_ACTS.filter(act => allowed.has(act))
	return filtered.length > 0 ? filtered : ALL_ACTS
}
