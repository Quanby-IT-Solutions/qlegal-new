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
	| "lawyer_ibp_card"
	| "lawyer_mcle_certificate"
	| "lawyer_ptr_receipt"
	| "profile_photo"
	| "quote_payment_proof"
	| "qredit_purchase_proof"
	| "recording_extension_proof"
	| "postpaid_waive_refund_proof"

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
		"lawyer_ibp_card",
		"lawyer_mcle_certificate",
		"lawyer_ptr_receipt",
		"profile_photo",
		"quote_payment_proof",
		"qredit_purchase_proof",
		"recording_extension_proof",
		"postpaid_waive_refund_proof",
	],
	"qlegal-sessions": ["session_recording"],
}

/** Flat allowlist derived from bucket maps — keeps upload parsing in sync with purpose definitions. */
export const ALL_FILE_PURPOSES: readonly QlegalFilePurpose[] = Object.values(BUCKET_PURPOSES).flat()

const ALL_FILE_PURPOSE_SET = new Set<string>(ALL_FILE_PURPOSES)

export function isQlegalFilePurpose(v: string): v is QlegalFilePurpose {
	return ALL_FILE_PURPOSE_SET.has(v)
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

export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024

export const VOID_REQUEST_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024

export const ENP_COMMISSION_CERTIFICATE_MAX_BYTES = 10 * 1024 * 1024

export const LAWYER_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024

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
			m === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
			// VD-28: Office documents are accepted so they can be converted to PDF on ingest.
			CONVERTIBLE_OFFICE_MIMES.has(m) ||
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

/**
 * VD-28 — Office documents other than DOCX that the documents bucket accepts so the upload
 * ingest can convert them to PDF (Gotenberg). Kept here, not imported, so this module stays
 * free of other files' imports.
 */
export const CONVERTIBLE_OFFICE_MIMES: ReadonlySet<string> = new Set([
	"application/msword",
	"application/vnd.oasis.opendocument.text",
	"application/rtf",
	"application/x-rtf",
	"text/rtf",
	"text/plain",
	"application/vnd.ms-excel",
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	"application/vnd.oasis.opendocument.spreadsheet",
	"application/vnd.ms-powerpoint",
	"application/vnd.openxmlformats-officedocument.presentationml.presentation",
	"application/vnd.oasis.opendocument.presentation",
])

export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

/**
 * T-013: QChat attachments, in step with the web allow-list (`upload-dm-attachment.ts`
 * `ALLOWED_MIME`). No SVG: an attachment is streamed from the API origin and SVG can carry script.
 */
export const DM_ATTACHMENT_MIMES: ReadonlySet<string> = new Set([
	"application/pdf",
	DOCX_MIME,
	"image/jpeg",
	"image/jpg",
	"image/png",
	"image/gif",
	"image/webp",
	"image/bmp",
])

export const DM_ATTACHMENT_TYPE_MESSAGE = "Only images, PDF, and DOCX files are allowed."

export function assertMimeAllowedForPurpose(purpose: QlegalFilePurpose, mime: string): void {
	const m = mime.toLowerCase()
	if (purpose === "dm_attachment") {
		if (DM_ATTACHMENT_MIMES.has(m)) return
		throw new BadRequestException(DM_ATTACHMENT_TYPE_MESSAGE)
	}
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
	if (
		purpose === "lawyer_ibp_card" ||
		purpose === "lawyer_mcle_certificate" ||
		purpose === "lawyer_ptr_receipt"
	) {
		if (m === "application/pdf" || m === "image/png" || m === "image/jpeg" || m === "image/webp") {
			return
		}
		throw new BadRequestException("Lawyer documents must be a PDF, PNG, JPG, or WEBP file")
	}
	if (
		purpose === "quote_payment_proof" ||
		purpose === "qredit_purchase_proof" ||
		purpose === "recording_extension_proof" ||
		purpose === "postpaid_waive_refund_proof"
	) {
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
	if (purpose === "org_logo" && sizeBytes > ORG_LOGO_MAX_BYTES) {
		throw new PayloadTooLargeException(`Logo exceeds maximum size of ${ORG_LOGO_MAX_BYTES} bytes`)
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
		(purpose === "lawyer_ibp_card" ||
			purpose === "lawyer_mcle_certificate" ||
			purpose === "lawyer_ptr_receipt") &&
		sizeBytes > LAWYER_DOCUMENT_MAX_BYTES
	) {
		throw new PayloadTooLargeException("Lawyer document exceeds the 10MB limit")
	}
	if (
		(purpose === "quote_payment_proof" ||
			purpose === "qredit_purchase_proof" ||
			purpose === "recording_extension_proof" ||
			purpose === "postpaid_waive_refund_proof") &&
		sizeBytes > QUOTE_PAYMENT_PROOF_MAX_BYTES
	) {
		throw new PayloadTooLargeException("Proof of payment exceeds the 10MB limit")
	}
}
