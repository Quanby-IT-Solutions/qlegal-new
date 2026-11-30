import { fetchRevisionPdf } from "../api/notarized-revisions.hooks"

/** Fetch a PDF with the session and hand it to the browser as a download. */
export async function downloadPdf(url: string, filename: string): Promise<void> {
	const bytes = await fetchRevisionPdf(url)
	const blobUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }))
	try {
		const anchor = document.createElement("a")
		anchor.href = blobUrl
		anchor.download = filename
		document.body.appendChild(anchor)
		anchor.click()
		anchor.remove()
	} finally {
		setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000)
	}
}

/** `QS-XXXXX-XXXXX.pdf`, safe for any file system. */
export function versionFilename(code: string): string {
	return `${code.replace(/[^\w.-]+/g, "-")}.pdf`
}
