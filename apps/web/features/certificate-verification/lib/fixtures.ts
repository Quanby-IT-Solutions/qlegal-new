export type CertificateStatus = "valid" | "invalid" | "not_found"

export interface CertificateData {
	id: string
	holderName: string
	issuedDate: string
	expiryDate: string
	certificateType: string
	status: CertificateStatus
}

/** Public demo IDs. They are not dated, so the examples do not look stale. */
export const SAMPLE_VALID_CERTIFICATE_ID = "SAMPLE-0001"
export const SAMPLE_EXPIRED_CERTIFICATE_ID = "SAMPLE-0002"

export const VALID_CERTIFICATE_IDS = [
	SAMPLE_VALID_CERTIFICATE_ID,
	SAMPLE_EXPIRED_CERTIFICATE_ID,
	"sample-0001",
]

export function lookupCertificate(id: string): CertificateData | null {
	const normalised = id.trim().toUpperCase()

	if (normalised === SAMPLE_VALID_CERTIFICATE_ID) {
		return {
			id: SAMPLE_VALID_CERTIFICATE_ID,
			holderName: "Maria Santos Cruz",
			issuedDate: "2026-01-15",
			expiryDate: "2028-01-15",
			certificateType: "Electronic Notary Public Certification",
			status: "valid",
		}
	}

	if (normalised === SAMPLE_EXPIRED_CERTIFICATE_ID) {
		return {
			id: SAMPLE_EXPIRED_CERTIFICATE_ID,
			holderName: "Juan Pedro Reyes",
			issuedDate: "2025-01-01",
			expiryDate: "2026-01-01",
			certificateType: "Electronic Notary Public Certification",
			status: "invalid",
		}
	}

	return null
}
