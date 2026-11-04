import {
	uploadDocumentReviewFile,
	uploadOpenDocumentFile,
} from "@/features/appointments/lib/upload-appointment-file"
import {
	buildCopyRequestVerificationPdfBytes,
	copyRequestVerificationPdfFile,
	validateCopyRequestVerification,
} from "@/features/legal-templates/lib/copy-request-verification-pdf"
import {
	defaultCopyRequestVerification,
	type CopyRequestVerificationData,
} from "@/features/legal-templates/types"

import type { NotarizationDocumentDetails } from "./notarization-request-details"

export const COPY_REQUEST_SESSION_DISPLAY_NAME = "Copy Request Verification.pdf"

/**
 * For Certified True Copy, the filled letter PDF becomes the file shown in REN/IEN.
 * Returns the uploaded letter's fileObjectId (or null when this document is not a copy request).
 */
export async function uploadCopyRequestSessionDocument(args: {
	details: NotarizationDocumentDetails
	notaryId: string | null | undefined
	/** Prefill when the booking already locked an ENP and the letter left it blank. */
	fallbackEnpName?: string | null
}): Promise<{ fileObjectId: string; displayName: string } | null> {
	if (args.details.notarizationType !== "copy_certification") return null

	const data: CopyRequestVerificationData = {
		...(args.details.copyRequestVerification ?? defaultCopyRequestVerification),
		enpName:
			args.details.copyRequestVerification?.enpName.trim() ||
			args.fallbackEnpName?.trim() ||
			"",
	}
	const validation = validateCopyRequestVerification(data)
	if (!validation.valid) {
		throw new Error(validation.errors[0] ?? "Complete the Copy Request form before submitting.")
	}

	const bytes = await buildCopyRequestVerificationPdfBytes(data)
	const file = copyRequestVerificationPdfFile(bytes, COPY_REQUEST_SESSION_DISPLAY_NAME)

	const uploaded = args.notaryId
		? await uploadDocumentReviewFile({ file, notaryId: args.notaryId })
		: await uploadOpenDocumentFile({ file })

	return {
		fileObjectId: uploaded.fileObjectId,
		displayName: COPY_REQUEST_SESSION_DISPLAY_NAME,
	}
}
