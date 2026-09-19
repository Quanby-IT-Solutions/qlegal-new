import type { ListMeetingDocumentSignersResult } from "@repo/contracts"

type MeetingSignerRow = ListMeetingDocumentSignersResult["signers"][number]

/**
 * True when every principal on the document has status "signed".
 * If there are no principal rows yet, returns false so the witness waits for roster sync.
 */
export function principalsHaveCompletedSigning(
	signers: MeetingSignerRow[] | null | undefined
): boolean {
	if (!signers?.length) return false
	const principals = signers.filter(s => s.role === "principal")
	if (principals.length === 0) return false
	return principals.every(s => s.status === "signed")
}
