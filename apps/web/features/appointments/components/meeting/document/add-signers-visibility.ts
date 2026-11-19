/**
 * When the ENP "Add Signers" / "Plot Signature Fields" actions are shown.
 * Live documents stay as they were: Add Signers only before the first
 * assignment and before plot; Plot once signers exist.
 * Pre-signed (pure or mixed): Add Signers first, until the ENP explicitly
 * saves the list once (`signersConfirmed`). After that, Add Signers is
 * replaced by Plot.
 */
export function shouldShowAddSigners(args: {
	canManageSigning: boolean
	hasDoconchainProject: boolean
	plotCompleted: boolean
	presignedEnpDoconchain: boolean
	signerUserIdsLength: number
	signersConfirmed?: boolean
}): boolean {
	if (!args.canManageSigning || !args.hasDoconchainProject || args.plotCompleted) {
		return false
	}
	if (args.presignedEnpDoconchain) return !args.signersConfirmed
	return args.signerUserIdsLength === 0
}

/**
 * Mid-session: ENP/secretary can reorder unsigned pending signers after assignment.
 * Hidden for queued 1:1 (schedule owns order) and when fewer than 2 pending remain.
 */
export function shouldShowChangeSigningOrder(args: {
	canManageSigning: boolean
	hasDoconchainProject: boolean
	signerUserIdsLength: number
	pendingNonNotaryCount: number
	allSignersDone: boolean
	declined?: boolean
	signerAdmissionMode?: "shared_room" | "queued_1to1"
}): boolean {
	if (!args.canManageSigning || !args.hasDoconchainProject) return false
	if (args.declined || args.allSignersDone) return false
	if (args.signerAdmissionMode === "queued_1to1") return false
	if (args.signerUserIdsLength === 0) return false
	return args.pendingNonNotaryCount >= 2
}

export function shouldShowPlotSignatureFields(args: {
	declined: boolean
	canManageSigning: boolean
	hasDoconchainProject: boolean
	presignedEnpDoconchain: boolean
	signerUserIdsLength: number
	plotCompleted: boolean
	allSignersDone: boolean
	hasPlotHandler: boolean
	mixedNeedsLiveSigners: boolean
	pendingLiveSignersLength: number
	signersConfirmed: boolean
}): boolean {
	if (
		args.declined ||
		!args.canManageSigning ||
		!args.hasDoconchainProject ||
		args.plotCompleted ||
		args.allSignersDone ||
		!args.hasPlotHandler
	) {
		return false
	}
	if (!(args.presignedEnpDoconchain || args.signerUserIdsLength > 0)) return false
	if (args.mixedNeedsLiveSigners && args.pendingLiveSignersLength === 0) return false
	if (args.presignedEnpDoconchain && !args.signersConfirmed) return false
	return true
}
