import {
	inferQlearnCertificatePdfUrl,
	isQlearnCertificateId,
} from "@/features/integration/lib/lms-certificate-download"

export function adminCertificateViewHref({
	apiBase,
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
	if (!isQlearnCertificateId(certificateId)) return undefined
	return inferQlearnCertificatePdfUrl(certificateId)
}
