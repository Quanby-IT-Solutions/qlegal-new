import type { SigningMode } from "@repo/contracts"

/**
 * The ENP's per-document choice wins for every notarial act. "Signed" means the parties
 * already signed the PDF: the ENP is the only live signer and everyone else is a Viewer.
 * The act type is accepted so existing callers stay compatible; it no longer changes the mode.
 */
export function resolveQuicksignSigningModeFromReview(
	reviewSigningMode: SigningMode | null | undefined,
	_notarizationType?: string | null
): SigningMode {
	return reviewSigningMode === "pre_signed" ? "pre_signed" : "live"
}

type PresignedSealProject = {
	signingMode?: string
	doconchainProjectUuid?: string | null
	signingProvider?: string | null
}

/**
 * Pre-signed upload that still needs the ENP to plot/sign the notarial seal.
 * qsign projects never get a DocOnChain UUID — treat `signingProvider === "qsign"` as the seal path.
 * Legacy DocOnChain rows still key off `doconchainProjectUuid`.
 * Archive-only pre-signed (no qsign provider, no DC UUID) skips live plot/sign.
 */
export function presignedNeedsEnpSealCeremony(qs: PresignedSealProject): boolean {
	if (qs.signingMode !== "pre_signed") return false
	if (qs.signingProvider === "qsign") return true
	return Boolean(qs.doconchainProjectUuid?.trim())
}

/**
 * Legacy DocOnChain-only check. Prefer {@link presignedNeedsEnpSealCeremony} for ceremony gates.
 * Keep this for sync/API paths that require a DocOnChain project UUID.
 */
export function presignedHasDoconchainProject(qs: {
	signingMode?: string
	doconchainProjectUuid?: string | null
}): boolean {
	return qs.signingMode === "pre_signed" && Boolean(qs.doconchainProjectUuid?.trim())
}

/**
 * Pre-signed ENP seal ceremony after fields are plotted — ENP must sign the seal.
 */
export function presignedRequiresEnpDoconchainSigning(
	qs: PresignedSealProject & {
		plotCompletedAt?: Date | null
	}
): boolean {
	return presignedNeedsEnpSealCeremony(qs) && Boolean(qs.plotCompletedAt)
}
