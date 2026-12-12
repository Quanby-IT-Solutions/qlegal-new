import type { UploadedDocument } from "../components/documents-upload-step"

function stripPdfExtension(name: string): string {
	return name.replace(/\.pdf$/i, "").trim()
}

/** True when the client has attached at least one file ready to submit. */
export function hasUploadedDocuments(documents: UploadedDocument[]): boolean {
	return documents.length > 0
}

/**
 * Request title derived from uploaded filenames until the ENP classifies documents.
 * Consultation with no files uses a fixed title.
 */
export function resolveUploadRequestTitle(
	documents: UploadedDocument[],
	options?: { appointmentPurpose?: "notarization" | "consultation" }
): string {
	if (documents.length === 0) {
		return options?.appointmentPurpose === "consultation" ? "Consultation" : ""
	}

	if (documents.length === 1) {
		const name = stripPdfExtension(documents[0]!.displayName)
		return name || "Document upload"
	}

	const first = stripPdfExtension(documents[0]!.displayName) || "Document"
	return `${first} + ${documents.length - 1} more`
}

/** Consultation may submit with no files; notarization always needs files. */
export function canSubmitDocumentUpload(args: {
	appointmentPurpose: "notarization" | "consultation"
	documents: UploadedDocument[]
	note?: string
	/** @deprecated The consultation disclaimer is gone; accepted for old callers and ignored. */
	disclaimerAccepted?: boolean
}): boolean {
	if (args.appointmentPurpose === "consultation") return true
	return hasUploadedDocuments(args.documents)
}
