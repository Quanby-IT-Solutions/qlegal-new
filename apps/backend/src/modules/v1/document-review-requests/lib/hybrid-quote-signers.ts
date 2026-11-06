import { HYBRID_MIN_SESSION_SIGNERS, hybridSessionSignerMinimumMessage } from "@repo/contracts"

export { HYBRID_MIN_SESSION_SIGNERS }

/** Returns an error message when a hybrid notarization session has too few signers. */
export function hybridQuoteSignerError(args: {
	sessionMode: "remote" | "in_person" | "hybrid"
	isConsultation: boolean
	signerCount: number
}): string | null {
	if (args.sessionMode !== "hybrid" || args.isConsultation) return null
	return hybridSessionSignerMinimumMessage(args.signerCount)
}
