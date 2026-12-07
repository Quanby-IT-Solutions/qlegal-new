import { BadRequestException } from "@nestjs/common"
import { createHash } from "node:crypto"

import {
	bytesLookLikePdf,
	bytesLookLikeZip,
	declaresZip,
	inspectPriorPdfSignatures,
	pdfHasSignature,
	PRESIGNED_PDF_NOTICE,
	ZIP_UPLOAD_MESSAGE,
	type PriorPdfSignatureSummary,
} from "@repo/contracts"
import type { PresignedPdfSignatureRecord } from "@repo/db/schema"

import { DOCX_MIME, type QlegalFilePurpose } from "../file-buckets"

/**
 * Uploads that become documents to notarize. A PDF e-signed elsewhere (Dropbox Sign, DocuSign,
 * Adobe Acrobat Sign, …) is accepted on these, stored byte for byte, and recorded as evidence.
 */
export const PRESIGNED_PDF_PURPOSES: ReadonlySet<QlegalFilePurpose> = new Set<QlegalFilePurpose>([
	"appointment_attachment",
	"qs_original",
])

export function isPresignedPdfPurpose(purpose: QlegalFilePurpose): boolean {
	return PRESIGNED_PDF_PURPOSES.has(purpose)
}

/**
 * The MIME a notarization upload really has, from its first bytes: `%PDF` is a PDF whatever the
 * client called it (an extension-less Dropbox download arrives as `application/octet-stream`).
 * A ZIP (other than a DOCX) is refused with {@link ZIP_UPLOAD_MESSAGE}; it is never unpacked.
 * Anything else keeps the client's MIME for the purpose allow-list to judge.
 */
export function sniffNotarizationUploadMime(
	head: Uint8Array,
	declared: { mime: string; fileName: string }
): string {
	if (bytesLookLikePdf(head)) return "application/pdf"
	const saysDocx =
		declared.mime.toLowerCase() === DOCX_MIME || /\.docx$/i.test(declared.fileName ?? "")
	if ((bytesLookLikeZip(head) && !saysDocx) || declaresZip(declared.fileName, declared.mime)) {
		throw new BadRequestException(ZIP_UPLOAD_MESSAGE)
	}
	return declared.mime
}

/** Where the untouched original of a pre-signed upload is kept, beside the stored object. */
export function presignedOriginalKey(s3Key: string): string {
	return `${s3Key}.signed-original`
}

export type PresignedPdfCapture = {
	sha256: string
	sizeBytes: number
	summary: PriorPdfSignatureSummary
}

/** The prior signatures of a PDF and the fingerprint of its bytes, or null when unsigned. */
export function capturePresignedPdf(bytes: Uint8Array): PresignedPdfCapture | null {
	if (!pdfHasSignature(bytes)) return null
	return {
		sha256: createHash("sha256").update(bytes).digest("hex"),
		sizeBytes: bytes.byteLength,
		summary: inspectPriorPdfSignatures(bytes),
	}
}

export function presignedSignatureRecords(
	summary: PriorPdfSignatureSummary
): PresignedPdfSignatureRecord[] {
	return summary.signatures.map(s => ({
		type: s.type,
		subFilter: s.subFilter,
		signerName: s.signerName,
		issuer: s.issuer,
		issuerOrganization: s.issuerOrganization,
		signingTime: s.signingTime,
		reason: s.reason,
		provider: s.provider,
		certification: s.certification,
		docMdpPermission: s.docMdpPermission,
		coversWholeFile: s.coversWholeFile,
	}))
}

/** What the upload response says about a pre-signed PDF (the client shows `notice`). */
export type PresignedPdfUploadInfo = {
	signatureCount: number
	certified: boolean
	docMdpPermission: 1 | 2 | 3 | null
	provider: string | null
	originalSha256: string
	notice: typeof PRESIGNED_PDF_NOTICE
}

export function presignedUploadInfo(capture: PresignedPdfCapture): PresignedPdfUploadInfo {
	return {
		signatureCount: capture.summary.signatures.length,
		certified: capture.summary.certified,
		docMdpPermission: capture.summary.docMdpPermission,
		provider: capture.summary.provider,
		originalSha256: capture.sha256,
		notice: PRESIGNED_PDF_NOTICE,
	}
}
