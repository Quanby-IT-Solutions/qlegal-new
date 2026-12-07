/**
 * When the ENP "Add Signers" / "Plot Signature Fields" actions are shown.
 * Live documents stay as they were: Add Signers only before the first
 * assignment and before plot; Plot once signers exist.
 * Pre-signed (pure or mixed): Add Signers first, until the ENP explicitly
 * saves the list once (`signersConfirmed`). After that, Add Signers is
 * replaced by Plot.
 * Plot is the first-time entry point only: once a qsign document has hand-placed
 * fields (`placedFieldCount > 0`, e.g. after a pre-session Save and close that
 * leaves plotCompletedAt null), the card offers Edit signature fields instead.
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
	/** Hand-placed qsign signer fields (the notary certificate slot is not counted). */
	placedFieldCount?: number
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
	// Always require a saved assignment roster before Plot (live and pre-signed).
	if (args.signerUserIdsLength <= 0) return false
	if (args.mixedNeedsLiveSigners && args.pendingLiveSignersLength === 0) return false
	if (args.presignedEnpDoconchain && !args.signersConfirmed) return false
	if ((args.placedFieldCount ?? 0) > 0) return false
	return true
}

/**
 * Edit signature fields on a qsign document that is not plot-completed yet.
 * Shown only once hand-placed fields exist (e.g. after Save and close), as
 * long as the caller may still place fields and nothing is signed or sent.
 * Hidden while Plot is the first-time entry point, and also when Plot is
 * hidden only because signers are not assigned or confirmed yet.
 */
export function shouldShowEditSignatureFields(args: {
	declined: boolean
	isQsignPlacement: boolean
	canManageSigning: boolean
	plotCompleted: boolean
	allSignersDone: boolean
	showPlotFields: boolean
	canEditFields: boolean
	/** Hand-placed qsign signer fields (the notary certificate slot is not counted). */
	placedFieldCount?: number
}): boolean {
	return (
		!args.declined &&
		args.isQsignPlacement &&
		args.canManageSigning &&
		!args.plotCompleted &&
		!args.showPlotFields &&
		!args.allSignersDone &&
		args.canEditFields &&
		(args.placedFieldCount ?? 0) > 0
	)
}

/** "1 field placed" / "N fields placed". */
export function placedFieldsText(count: number): string {
	return `${count} ${count === 1 ? "field" : "fields"} placed`
}
