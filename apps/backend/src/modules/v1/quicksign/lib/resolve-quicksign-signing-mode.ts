import type { SigningMode } from "@repo/contracts"

type NotarizationType =
	| "acknowledgment"
	| "jurat"
	| "oath_affirmation"
	| "copy_certification"
	| "signature_witnessing"

export function resolveQuicksignSigningModeFromReview(
	reviewSigningMode: SigningMode | null | undefined,
	notarizationType: NotarizationType
): SigningMode {
	if (reviewSigningMode !== "pre_signed") return "live"
	if (notarizationType === "acknowledgment" || notarizationType === "oath_affirmation") {
		return "pre_signed"
	}
	return "live"
}
