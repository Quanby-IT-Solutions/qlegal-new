import type { Appointment } from "@repo/contracts"

type NotarizationType = Appointment["notarizationType"]

const ALL_ACTS: NotarizationType[] = [
	"acknowledgment",
	"jurat",
	"oath_affirmation",
	"signature_witnessing",
]

/**
 * RON-143: only the four notarial acts are quoted for new work. Certified True Copy, inspection
 * and reproduction start from Notarized (an existing record keeps its type).
 *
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
