import type { SigningMode } from "@repo/contracts"

/**
 * The ENP's per-document choice wins for every notarial act. "Signed" means the parties
 * already signed the PDF: the ENP is the only DocOnChain Signer and everyone else is a Viewer.
 * The act type is accepted so existing callers stay compatible; it no longer changes the mode.
 */
export function resolveQuicksignSigningModeFromReview(
	reviewSigningMode: SigningMode | null | undefined,
	_notarizationType?: string | null
): SigningMode {
	return reviewSigningMode === "pre_signed" ? "pre_signed" : "live"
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
