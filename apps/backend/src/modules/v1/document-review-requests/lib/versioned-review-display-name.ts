/**
 * QUA-298: after a replace/version upload, the visible label should follow the
 * newly uploaded file's name — not the previous document's name with only `_vN`
 * bumped. Internal version numbers still appear as a `_vN` suffix so history
 * stays readable.
 */

/** Prefer the uploaded file's own name; fall back to storage then the prior label. */
export function preferredUploadedReviewFileName(args: {
	inputDisplayName?: string | null
	uploadedFileNameFromStorage?: string | null
	previousDisplayName?: string | null
}): string {
	return (
		args.inputDisplayName?.trim() ||
		args.uploadedFileNameFromStorage?.trim() ||
		args.previousDisplayName?.trim() ||
		"Document"
	)
}

/** Strip extension / prior `_vN`, then attach `_v{version}.pdf` for the UI label. */
export function versionedReviewDisplayName(
	rawName: string | null | undefined,
	version: number
): string {
	const base =
		(rawName?.trim() || "Document")
			.replace(/\.[A-Za-z0-9]{1,5}$/, "")
			.replace(/_v\d+$/i, "")
			.trim() || "Document"
	return `${base}_v${version}.pdf`
}
