import { extractRawText } from "mammoth"

export type DocumentSourceType = "docx" | "markdown" | "text"

const SOURCE_TYPE_BY_MIME: Record<string, DocumentSourceType> = {
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
	"text/markdown": "markdown",
	"text/plain": "text",
}

export function resolveDocumentSourceType(mimeType: string): DocumentSourceType | null {
	return SOURCE_TYPE_BY_MIME[mimeType.toLowerCase()] ?? null
}

/**
 * Standalone document text extraction for the admin knowledge-intake queue — DOCX, Markdown,
 * and plain text. Deliberately self-contained: no shared code with the frontend's
 * browser-side DOCX placeholder editor, and no dependency on the OCR/vision extraction path.
 */
export async function extractDocumentText(
	buffer: Buffer,
	sourceType: DocumentSourceType
): Promise<string> {
	if (sourceType === "docx") {
		const { value } = await extractRawText({ buffer })
		return value.trim()
	}
	// Markdown and plain text need no parsing — the file content is the text.
	return buffer.toString("utf-8").trim()
}
