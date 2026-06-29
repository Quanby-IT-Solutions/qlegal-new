"use client"

/**
 * Client-side document text extraction for Contract Copilot review uploads.
 * Supports PDF (pdfjs-dist), DOCX (mammoth), and plain text / markdown.
 * Extraction runs entirely in the browser; only the resulting text is sent
 * to the backend review endpoint.
 */

export const ACCEPTED_UPLOAD_EXTENSIONS = [".pdf", ".docx", ".txt", ".md"] as const
export const ACCEPTED_UPLOAD_ACCEPT =
	"application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,.pdf,.docx,.txt,.md"

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024 // 5 MB

export class DocumentExtractionError extends Error {}

function fileExtension(name: string) {
	const dot = name.lastIndexOf(".")
	return dot === -1 ? "" : name.slice(dot).toLowerCase()
}

async function extractPdf(file: File): Promise<string> {
	const pdfjs = await import("pdfjs-dist")
	// Self-hosted, same-origin worker (copied to /public) — avoids loading a
	// third-party CDN script that would process sensitive contract content.
	pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"

	const data = new Uint8Array(await file.arrayBuffer())
	const loadingTask = pdfjs.getDocument({ data })
	const doc = await loadingTask.promise
	const pages: string[] = []
	for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
		const page = await doc.getPage(pageNumber)
		const content = await page.getTextContent()
		const text = content.items.map(item => ("str" in item ? item.str : "")).join(" ")
		pages.push(text)
	}
	await loadingTask.destroy()
	return pages.join("\n\n")
}

async function extractDocx(file: File): Promise<string> {
	const mammoth = await import("mammoth")
	const arrayBuffer = await file.arrayBuffer()
	const result = await mammoth.extractRawText({ arrayBuffer })
	return result.value
}

async function extractPlainText(file: File): Promise<string> {
	return file.text()
}

export async function extractDocumentText(file: File): Promise<string> {
	if (file.size > MAX_UPLOAD_BYTES) {
		throw new DocumentExtractionError("File is larger than the 5 MB limit.")
	}

	const extension = fileExtension(file.name)
	let raw = ""
	try {
		if (extension === ".pdf") {
			raw = await extractPdf(file)
		} else if (extension === ".docx") {
			raw = await extractDocx(file)
		} else if (extension === ".txt" || extension === ".md") {
			raw = await extractPlainText(file)
		} else {
			throw new DocumentExtractionError(
				"Unsupported file type. Upload a PDF, DOCX, TXT, or MD file."
			)
		}
	} catch (caught) {
		if (caught instanceof DocumentExtractionError) throw caught
		throw new DocumentExtractionError("Could not read this file. It may be corrupted or scanned.")
	}

	const normalized = raw
		.replace(/\r\n/g, "\n")
		.replace(/[ \t]+\n/g, "\n")
		.trim()
	if (normalized.length === 0) {
		throw new DocumentExtractionError(
			"No selectable text found. Scanned image PDFs are not supported yet."
		)
	}
	return normalized
}
