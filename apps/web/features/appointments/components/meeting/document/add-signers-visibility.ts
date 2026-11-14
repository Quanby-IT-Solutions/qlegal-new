/**
 * When the ENP "Add Signers" action is shown on a meeting document.
 * Live documents stay as they were: only before the first assignment and
 * before plot. Pre-signed (pure or mixed) stay available until plot so the
 * ENP can manually assign pre-signed people as viewers (and unsigned parties
 * as signers).
 */
export function shouldShowAddSigners(args: {
	canManageSigning: boolean
	hasDoconchainProject: boolean
	plotCompleted: boolean
	presignedEnpDoconchain: boolean
	signerUserIdsLength: number
}): boolean {
	if (!args.canManageSigning || !args.hasDoconchainProject || args.plotCompleted) {
		return false
	}
	if (args.presignedEnpDoconchain) return true
	return args.signerUserIdsLength === 0
}
