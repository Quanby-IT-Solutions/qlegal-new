import { BadRequestException, PayloadTooLargeException } from "@nestjs/common"

/** Matches `file_objects.bucket` in `@repo/db/schema`. */
export type QlegalFileBucket = "qlegal-kyc" | "qlegal-documents" | "qlegal-sessions"

/** Matches `file_objects.purpose` in `@repo/db/schema`. */
export type QlegalFilePurpose =
	| "kyc_id"
	| "kyc_liveness"
	| "kyc_national_id"
	| "qs_original"
	| "qs_signed"
	| "ai_analysis"
	| "session_recording"
	| "generated_certificate"
	| "registry_pdf"
	| "appointment_attachment"
	| "commission_application"
	| "commission_opposition"
	| "compliance_export"
	| "dm_attachment"
	| "legal_template_upload"
	| "org_logo"
	| "void_request_attachment"
	| "enp_commission_certificate"
	| "profile_photo"
	| "quote_payment_proof"
	| "qredit_purchase_proof"

const BUCKET_PURPOSES: Record<QlegalFileBucket, readonly QlegalFilePurpose[]> = {
	"qlegal-kyc": ["kyc_id", "kyc_liveness", "kyc_national_id"],
	"qlegal-documents": [
		"qs_original",
		"qs_signed",
		"ai_analysis",
		"generated_certificate",
		"registry_pdf",
		"appointment_attachment",
		"commission_application",
		"commission_opposition",
		"compliance_export",
		"dm_attachment",
		"legal_template_upload",
		"org_logo",
		"void_request_attachment",
		"enp_commission_certificate",
		"profile_photo",
		"quote_payment_proof",
		"qredit_purchase_proof",
	],
	"qlegal-sessions": ["session_recording"],
}

/** Soft cap for DM attach uploads (documents bucket max is higher). */
export const DM_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024

/** Default combined size of appointment_attachment files in one review request (15MB free tier). */
export const MEETING_DOCUMENT_REQUEST_MAX_BYTES = 15 * 1024 * 1024

export function requestMaxBytesForLimitMb(limitMb: number): number {
	const mb = Math.floor(limitMb)
	if (!Number.isFinite(mb) || mb <= 0) return MEETING_DOCUMENT_REQUEST_MAX_BYTES
	return mb * 1024 * 1024
}

/** Aggregate size check for appointment_attachment files on one review request. */
export function assertMeetingDocumentRequestTotalBytes(
	totalBytes: number,
	maxBytes: number = MEETING_DOCUMENT_REQUEST_MAX_BYTES
): void {
	const capped = Math.max(1, Math.floor(maxBytes))
	const total =
		typeof totalBytes === "number" && Number.isFinite(totalBytes) && totalBytes >= 0
			? totalBytes
			: 0
	if (total > capped) {
		const maxMb = Math.floor(capped / (1024 * 1024))
		throw new BadRequestException(`Total upload size cannot exceed ${maxMb}MB per request`)
	}
}

export const ORG_LOGO_MAX_BYTES = 2 * 1024 * 1024

/**
 * Cap for documents that will be sent to the signing provider.
 *
 * **The documents bucket allows 50 MB and DocuSign refuses anything over 25 MB**, so the
 * platform accepted files it could never notarise. The refusal arrived at
 * `createEnvelope` — mid-session, in front of a waiting client, as
 * `Request failed with status code 413` — which is both the latest possible moment to
 * learn it and the least useful way to be told.
 *
 * Checked at upload instead, where the ENP can still do something about it: swap the file,
 * compress it, or split it before anyone is waiting.
 *
 * @see https://developers.docusign.com/docs/esign-rest-api/esign101/rules-and-limits/
 */
export const SIGNABLE_DOCUMENT_MAX_BYTES = 25 * 1024 * 1024

/**
 * Purposes whose files end up in a signing envelope.
 *
 * Deliberately narrow: the other purposes in this bucket — recordings' sibling exports,
 * compliance dumps, AI analysis inputs — never reach a provider and keep the bucket's own
 * 50 MB allowance. Capping the whole bucket at 25 MB to fix signing would shrink limits
 * for uploads that have nothing to do with it.
 */
const SIGNABLE_PURPOSES: readonly QlegalFilePurpose[] = ["qs_original", "appointment_attachment"]

export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024

export const VOID_REQUEST_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024

export const ENP_COMMISSION_CERTIFICATE_MAX_BYTES = 10 * 1024 * 1024

export const QUOTE_PAYMENT_PROOF_MAX_BYTES = 10 * 1024 * 1024

/** Long screen captures (20–30+ min) can exceed 2GB; keep in sync with meeting-recording multer limits. */
export const SESSION_RECORDING_MAX_BYTES = 4 * 1024 * 1024 * 1024

const BUCKET_MAX_BYTES: Record<QlegalFileBucket, number> = {
	"qlegal-kyc": 10 * 1024 * 1024,
	"qlegal-documents": 50 * 1024 * 1024,
	"qlegal-sessions": SESSION_RECORDING_MAX_BYTES,
}

export function assertPurposeForBucket(bucket: QlegalFileBucket, purpose: QlegalFilePurpose): void {
	if (!BUCKET_PURPOSES[bucket].includes(purpose)) {
		throw new BadRequestException(`purpose "${purpose}" is not allowed for bucket "${bucket}"`)
	}
}

export function maxBytesForBucket(bucket: QlegalFileBucket): number {
	return BUCKET_MAX_BYTES[bucket]
}

function isImageMime(mime: string): boolean {
	return mime.startsWith("image/")
}

function isVideoMime(mime: string): boolean {
	return mime.startsWith("video/")
}

function isAudioMime(mime: string): boolean {
	return mime.startsWith("audio/")
}

export function assertMimeAllowedForBucket(bucket: QlegalFileBucket, mime: string): void {
	const m = mime.toLowerCase()
	if (bucket === "qlegal-kyc") {
		if (m === "application/pdf" || isImageMime(m)) {
			return
		}
	}
	if (bucket === "qlegal-documents") {
		if (
			m === "application/pdf" ||
			m === "application/msword" ||
			m === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
			isImageMime(m)
		) {
			return
		}
	}
	if (bucket === "qlegal-sessions") {
		if (
			isVideoMime(m) ||
			isAudioMime(m) ||
			m === "application/octet-stream" ||
			m === "application/webm"
		) {
			return
		}
	}
	throw new BadRequestException(`MIME type "${mime}" is not allowed for bucket "${bucket}"`)
}

export function assertMimeAllowedForPurpose(purpose: QlegalFilePurpose, mime: string): void {
	const m = mime.toLowerCase()
	if (purpose === "legal_template_upload") {
		if (
			m === "application/pdf" ||
			m === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
		) {
			return
		}
		throw new BadRequestException(`MIME type "${mime}" is not allowed for legal template uploads`)
	}
	if (purpose === "org_logo") {
		if (m === "image/png" || m === "image/jpeg" || m === "image/webp" || m === "image/svg+xml") {
			return
		}
		throw new BadRequestException(`MIME type "${mime}" is not allowed for firm logos`)
	}
	if (purpose === "profile_photo") {
		// No SVG: profile photos are served publicly and SVG can carry script.
		if (m === "image/png" || m === "image/jpeg" || m === "image/webp") return
		throw new BadRequestException("Profile photos must be a PNG, JPG, or WEBP image")
	}
	if (purpose === "void_request_attachment") {
		if (m === "application/pdf") return
		throw new BadRequestException("Void request attachments must be PDF files")
	}
	if (purpose === "enp_commission_certificate") {
		if (m === "application/pdf" || m === "image/png" || m === "image/jpeg" || m === "image/webp") {
			return
		}
		throw new BadRequestException("Commission certificates must be a PDF, PNG, JPG, or WEBP file")
	}
	if (purpose === "quote_payment_proof" || purpose === "qredit_purchase_proof") {
		if (m === "application/pdf" || m === "image/png" || m === "image/jpeg" || m === "image/webp") {
			return
		}
		throw new BadRequestException("Proof of payment must be a PDF, PNG, JPG, or WEBP file")
	}
}

export function assertFileSizeForBucket(bucket: QlegalFileBucket, sizeBytes: number): void {
	const max = maxBytesForBucket(bucket)
	if (sizeBytes > max) {
		throw new PayloadTooLargeException(
			`File exceeds maximum size of ${max} bytes for bucket "${bucket}"`
		)
	}
}

export function assertFileSizeForPurpose(purpose: QlegalFilePurpose, sizeBytes: number): void {
	if (purpose === "org_logo") {
		if (sizeBytes > ORG_LOGO_MAX_BYTES) {
			throw new PayloadTooLargeException(
				`Logo exceeds maximum size of ${ORG_LOGO_MAX_BYTES} bytes`
			)
		}
		return
	}

	if (SIGNABLE_PURPOSES.includes(purpose) && sizeBytes > SIGNABLE_DOCUMENT_MAX_BYTES) {
		const mb = (n: number) => `${(n / (1024 * 1024)).toFixed(1)} MB`
		// Says the size, the limit and the remedy. The message this replaces named a byte
		// count and a bucket name, neither of which means anything to the person holding
		// the document.
		throw new PayloadTooLargeException(
			`This document is ${mb(sizeBytes)}, over the ${mb(SIGNABLE_DOCUMENT_MAX_BYTES)} ` +
				`limit for documents that will be signed. Compress the PDF, or split it into ` +
				`separate documents, and upload it again.`
		)
	}
	if (purpose === "profile_photo" && sizeBytes > PROFILE_PHOTO_MAX_BYTES) {
		throw new PayloadTooLargeException("Profile photo exceeds the 5MB limit")
	}
	if (purpose === "void_request_attachment" && sizeBytes > VOID_REQUEST_ATTACHMENT_MAX_BYTES) {
		throw new PayloadTooLargeException("Void request attachment exceeds the 10MB limit")
	}
	if (
		purpose === "enp_commission_certificate" &&
		sizeBytes > ENP_COMMISSION_CERTIFICATE_MAX_BYTES
	) {
		throw new PayloadTooLargeException("Commission certificate exceeds the 10MB limit")
	}
	if (
		(purpose === "quote_payment_proof" || purpose === "qredit_purchase_proof") &&
		sizeBytes > QUOTE_PAYMENT_PROOF_MAX_BYTES
	) {
		throw new PayloadTooLargeException("Proof of payment exceeds the 10MB limit")
	}
}
