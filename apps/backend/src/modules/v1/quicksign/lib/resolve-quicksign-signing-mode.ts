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

/** Pre-signed upload with a DocOnChain project — ENP plots and signs the notarial seal. */
export function presignedHasDoconchainProject(qs: {
	signingMode?: string
	doconchainProjectUuid?: string | null
}): boolean {
	return qs.signingMode === "pre_signed" && Boolean(qs.doconchainProjectUuid?.trim())
}

/**
 * IEN/REN pre-signed uploads: principal signed on the file; ENP still plots and signs in DocOnChain.
 * Archive-only pre-signed (no DC project) skips that live signing path.
 */
export function presignedRequiresEnpDoconchainSigning(qs: {
	signingMode?: string
	doconchainProjectUuid?: string | null
	plotCompletedAt?: Date | null
}): boolean {
	return presignedHasDoconchainProject(qs) && Boolean(qs.plotCompletedAt)
}
