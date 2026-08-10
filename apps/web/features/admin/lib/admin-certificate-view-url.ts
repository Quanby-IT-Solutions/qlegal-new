/**
 * Admin certificate open URL — prefer the qLegal admin QLearn proxy (session auth),
 * else a stored file object. Never return a raw S3 URL.
 *
 * QLearn is the source of truth: the admin proxy resolves the PDF by ENP user id,
 * so a stored `QLRN-*` certificate id is not required.
 */
export function adminCertificateViewHref({
	apiBase,
	userId,
	certificateId: _certificateId,
	fileObjectId,
	allowLmsFetch = true,
}: {
	apiBase: string
	userId: string
	certificateId?: string | null
	fileObjectId?: string | null
	/** When true (default), use the admin LMS proxy by ENP user id. */
	allowLmsFetch?: boolean
}): string | undefined {
	const base = apiBase.replace(/\/$/, "")
	if (userId.trim() && allowLmsFetch) {
		return `${base}/v1/integration/lms/training/certificate/admin/${encodeURIComponent(userId)}/download`
	}
	if (fileObjectId?.trim()) {
		return `${base}/v1/files/${encodeURIComponent(fileObjectId)}`
	}
	return undefined
}
