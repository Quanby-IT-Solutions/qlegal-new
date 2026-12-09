/**
 * Whether a QSign IEN plot must carry hand-placed fields for the parties.
 *
 * A live document always has a principal who still signs, so a plot with no hand-placed
 * field means the plotted fields were lost. A pre-signed document whose parties all
 * signed the uploaded PDF has nobody left to sign but the ENP, whose body signature is
 * optional: the locked certificate slot covers the notarization. Its plot can be complete
 * with no hand-placed field at all, and must not be reopened for that.
 */
export function qsignPlotNeedsPartyFields(
	signers: ReadonlyArray<{ role: string; signedAt: Date | string | null }>
): boolean {
	return signers.some(signer => signer.role !== "notary" && !signer.signedAt)
}
