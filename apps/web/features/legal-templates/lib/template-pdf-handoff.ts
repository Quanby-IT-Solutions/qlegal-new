/**
 * Client-side in-memory handoff for generated template PDFs so clicking
 * "Send for notarization" on /templates carries the filled PDF straight into
 * /transactions/create?from=template without a download-and-reupload loop.
 */

let pendingTemplatePdf: File | null = null
let activeCaptureHandler: ((file: File) => void) | null = null

export function setPendingTemplatePdf(file: File | null): void {
	pendingTemplatePdf = file
}

export function consumePendingTemplatePdf(): File | null {
	const file = pendingTemplatePdf
	pendingTemplatePdf = null
	return file
}

export function peekPendingTemplatePdf(): File | null {
	return pendingTemplatePdf
}

/** Called by pdf-export.ts downloadPdf() to check whether an export should be captured instead of downloaded. */
export function tryCaptureExportedPdf(blob: Blob, filename: string): boolean {
	if (!activeCaptureHandler) return false
	const file = new File([blob], filename, { type: "application/pdf" })
	activeCaptureHandler(file)
	return true
}

/** Run an async template export function and capture its generated PDF File instead of downloading it. */
export async function runWithPdfCapture(exportFn: () => Promise<void> | void): Promise<File | null> {
	let captured: File | null = null
	const prev = activeCaptureHandler
	activeCaptureHandler = file => {
		captured = file
	}
	try {
		await exportFn()
	} finally {
		activeCaptureHandler = prev
	}
	return captured
}
