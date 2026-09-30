export type VoidRequestAttachmentFile = {
	ownerUserId: string
	purpose: string
	mime: string
	subOrgId: string
}

/** Client's own PDF uploaded via `POST /files/void-request-attachment` (stored under the ENP's sub-org). */
export function isValidVoidRequestAttachment(
	file: VoidRequestAttachmentFile | null | undefined,
	clientUserId: string,
	enpSubOrgId: string | null | undefined
): boolean {
	if (!file || !enpSubOrgId) return false
	return (
		file.ownerUserId === clientUserId &&
		file.purpose === "void_request_attachment" &&
		file.mime.toLowerCase() === "application/pdf" &&
		file.subOrgId === enpSubOrgId
	)
}
