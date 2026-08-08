import { isQlearnCertificateId } from "@/features/integration/lib/lms-certificate-download"

/** Admin certificate open URL — prefer stored files, else qLegal admin proxy (not raw S3). */
export function adminCertificateViewHref({
	apiBase,
	userId,
	certificateId,
	fileObjectId,
}: {
	apiBase: string
	userId: string
	certificateId?: string | null
	fileObjectId?: string | null
}): string | undefined {
	const base = apiBase.replace(/\/$/, "")
	if (fileObjectId?.trim()) {
		return `${base}/v1/files/${encodeURIComponent(fileObjectId)}`
	}
	if (!userId.trim() || !isQlearnCertificateId(certificateId)) return undefined
	return `${base}/v1/integration/lms/training/certificate/admin/${encodeURIComponent(userId)}/download`
}
