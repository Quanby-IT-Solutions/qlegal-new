type IenClientTurnAttachment = {
	fileObjectId: string
	signingMode?: "live" | "pre_signed" | null
}

type IenSignerStatus = {
	userId: string
	role: "notary" | "principal" | "witness"
	status: "signed" | "current" | "waiting"
	isViewer?: boolean
}

type IenDocumentSignerStatus = {
	signers: IenSignerStatus[]
	unlinkedSigners?: Array<{ role: "notary" | "principal" | "witness" }>
}

/**
 * Confirms that an in-session IEN client has completed every live IEN document and
 * that its ENP's notarial signature is the only remaining signing step.
 *
 * The result is deliberately false while document data is incomplete or a document
 * is pre-signed, so callers preserve their existing client guidance until the state
 * is authoritative.
 */
export function resolveIenClientSigningTurn(input: {
	attachments: readonly IenClientTurnAttachment[]
	clientUserId: string | undefined
	signerStatuses: Readonly<Record<string, IenDocumentSignerStatus | undefined>>
}): boolean {
	if (!input.clientUserId || input.attachments.length === 0) return false
	if (input.attachments.some(attachment => attachment.signingMode !== "live")) return false

	return input.attachments.every(attachment => {
		const signers = input.signerStatuses[attachment.fileObjectId]?.signers
		if (!signers?.length) return false
		const unlinkedSigners = input.signerStatuses[attachment.fileObjectId]?.unlinkedSigners ?? []

		const requiredNonEnpSigners = signers.filter(
			signer => signer.role !== "notary" && signer.isViewer !== true
		)
		const principals = requiredNonEnpSigners.filter(signer => signer.role === "principal")
		const enpSigners = signers.filter(signer => signer.role === "notary")

		return (
			principals.some(
				signer => signer.userId === input.clientUserId && signer.status === "signed"
			) &&
			principals.length > 0 &&
			unlinkedSigners.every(signer => signer.role === "notary") &&
			requiredNonEnpSigners.every(signer => signer.status === "signed") &&
			enpSigners.length > 0 &&
			enpSigners.every(signer => signer.status !== "signed")
		)
	})
}
