/** Fail closed when a notarial certificate would be sealed with an empty party table. */
export function assertDoconchainCertificateStampHasPartySigners(args: {
	notarialTemplate: number
	expectedPartyCount: number
	resolvedSignerCount: number
	logContext: string
}): void {
	if (args.notarialTemplate === 0) return
	if (args.expectedPartyCount <= 0) return
	if (args.resolvedSignerCount > 0) return
	throw new Error(
		`Notarial certificate stamp has no party signers (expected ${args.expectedPartyCount}) for ${args.logContext}. Assign principals/witnesses before creating the DocOnChain project, or recreate the draft after assign.`
	)
}
