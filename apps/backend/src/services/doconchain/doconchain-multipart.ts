/**
 * DocOnChain multipart helpers.
 *
 * CRITICAL: Never put user/document titles into `filename="..."`. Quotes, CR/LF,
 * backslashes, and non-ASCII break Content-Disposition so DocOnChain mis-parses
 * the PDF and returns:
 *   "The uploaded file(s) is either corrupted, encrypted, or unsupported."
 *
 * Legacy quanby meeting create always used a fixed ASCII name for this reason.
 */
export const DOCONCHAIN_UPLOAD_FILENAME = "document.pdf"

/** ASCII-only multipart filename; empty/unsafe input → document.pdf. */
export function sanitizeDoconchainMultipartFilename(filename: string): string {
	const cleaned = filename
		.replace(/[\r\n"\\]/g, "")
		.replace(/[^\x20-\x7E]+/g, "_")
		.replace(/[^\w.\-]+/g, "_")
		.replace(/_+/g, "_")
		.replace(/^[_.]+|[_.]+$/g, "")
		.trim()
		.slice(0, 80)
	if (!cleaned) return DOCONCHAIN_UPLOAD_FILENAME
	return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`
}

export function buildDoconchainMultipartBody(
	boundary: string,
	fields: Record<string, string>,
	files?: Record<string, { filename: string; contentType: string; data: Buffer }>
): Buffer {
	const chunks: Buffer[] = []
	for (const [k, v] of Object.entries(fields)) {
		chunks.push(
			Buffer.from(
				`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`,
				"utf8"
			)
		)
	}
	if (files) {
		for (const [k, f] of Object.entries(files)) {
			const safeName = sanitizeDoconchainMultipartFilename(f.filename)
			const head = Buffer.from(
				`--${boundary}\r\nContent-Disposition: form-data; name="${k}"; filename="${safeName}"\r\nContent-Type: ${f.contentType}\r\n\r\n`,
				"utf8"
			)
			chunks.push(head, f.data, Buffer.from("\r\n", "utf8"))
		}
	}
	chunks.push(Buffer.from(`--${boundary}--\r\n`, "utf8"))
	return Buffer.concat(chunks)
}

/**
 * Create-project uploads always use a fixed filename so title characters cannot
 * corrupt the multipart frame regardless of caller input.
 */
export function buildDoconchainCreateProjectMultipart(args: {
	boundary: string
	fields: Record<string, string>
	pdf: Buffer
}): Buffer {
	return buildDoconchainMultipartBody(args.boundary, args.fields, {
		file: {
			filename: DOCONCHAIN_UPLOAD_FILENAME,
			contentType: "application/pdf",
			data: args.pdf,
		},
	})
}

/** True when the multipart body still contains an intact PDF payload after framing. */
export function multipartContainsIntactPdf(body: Buffer, pdf: Buffer): boolean {
	const idx = body.indexOf(pdf)
	if (idx < 0) return false
	const after = body.subarray(idx + pdf.length, idx + pdf.length + 2)
	return after.equals(Buffer.from("\r\n"))
}
