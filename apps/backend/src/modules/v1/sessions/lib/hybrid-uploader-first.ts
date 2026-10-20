/**
 * Hybrid sessions: the booking client (uploader) always signs first among the non-ENP signers.
 * Others keep their submitted relative order. Remote and in-person orders are returned untouched.
 */
export function pinHybridUploaderFirst<T extends { userId: string }>(
	signers: T[],
	apt: { sessionMode: string | null; clientUserId: string | null | undefined }
): T[] {
	if (apt.sessionMode !== "hybrid" || !apt.clientUserId) return signers
	const uploader = signers.find(s => s.userId === apt.clientUserId)
	if (!uploader) return signers
	return [uploader, ...signers.filter(s => s !== uploader)]
}
