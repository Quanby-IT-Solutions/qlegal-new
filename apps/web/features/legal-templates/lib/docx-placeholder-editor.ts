const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

export const PLACEHOLDER_KEY_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*$/

export function isValidPlaceholderKey(key: string) {
	return PLACEHOLDER_KEY_PATTERN.test(key.trim())
}

export function placeholderToken(key: string) {
	return `{{${key.trim()}}}`
}

export function detectPlaceholderKeys(text: string) {
	const keys = new Set<string>()
	for (const match of text.matchAll(/{{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*}}/g)) {
		if (match[1]) keys.add(match[1])
	}
	return [...keys]
}

export async function extractDocxText(file: File) {
	const mammoth = await import("mammoth")
	const result = await mammoth.default.extractRawText({ arrayBuffer: await file.arrayBuffer() })
	return result.value.trim()
}

function decodeXmlText(value: string) {
	return value
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&quot;", '"')
		.replaceAll("&apos;", "'")
		.replaceAll("&amp;", "&")
}

const WORD_PARAGRAPH_PATTERN = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g
const WORD_TEXT_PATTERN = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g

function extractTextFromDocumentXml(documentXml: string) {
	const paragraphs: string[] = []
	for (const paragraph of documentXml.matchAll(WORD_PARAGRAPH_PATTERN)) {
		const text = [...(paragraph[1] ?? "").matchAll(WORD_TEXT_PATTERN)]
			.map(match => decodeXmlText(match[1] ?? ""))
			.join("")
		paragraphs.push(text)
	}
	return paragraphs.join("\n").trim()
}

function escapeXml(value: string) {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;")
}

function documentTextToParagraphs(text: string) {
	return text
		.replace(/\r\n/g, "\n")
		.split("\n")
		.map(line => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`)
		.join("")
}

function replaceDocumentBodyText(documentXml: string, text: string) {
	const bodyOpenMatch = documentXml.match(/<w:body\b[^>]*>/)
	const bodyCloseIndex = documentXml.lastIndexOf("</w:body>")
	if (bodyOpenMatch?.index === undefined || bodyCloseIndex < 0) {
		throw new Error("DOCX source is missing w:body")
	}

	const bodyOpenEnd = bodyOpenMatch.index + bodyOpenMatch[0].length
	const bodyContent = documentXml.slice(bodyOpenEnd, bodyCloseIndex)
	const sectionPropertiesStart = bodyContent.lastIndexOf("<w:sectPr")
	const sectionProperties =
		sectionPropertiesStart >= 0 ? bodyContent.slice(sectionPropertiesStart) : ""

	return (
		documentXml.slice(0, bodyOpenEnd) +
		documentTextToParagraphs(text) +
		sectionProperties +
		documentXml.slice(bodyCloseIndex)
	)
}

function appendPlaceholderParagraphs(documentXml: string, text: string) {
	const textKeys = detectPlaceholderKeys(text)
	if (textKeys.length === 0) return documentXml

	const sourceKeys = new Set(detectPlaceholderKeys(extractTextFromDocumentXml(documentXml)))
	const hasNewPlaceholder = textKeys.some(key => !sourceKeys.has(key))
	if (!hasNewPlaceholder) return documentXml

	return replaceDocumentBodyText(documentXml, text)
}

export async function createPreparedDocxFile({
	sourceFile,
	text,
}: {
	sourceFile: File
	text: string
}) {
	const { default: PizZip } = await import("pizzip")
	const zip = new PizZip(await sourceFile.arrayBuffer())
	if (!zip.file("word/document.xml")) {
		throw new Error("DOCX source is missing word/document.xml")
	}
	const documentXml = zip.file("word/document.xml")?.asText()
	if (documentXml === undefined) {
		throw new Error("DOCX source is missing word/document.xml")
	}
	zip.file("word/document.xml", appendPlaceholderParagraphs(documentXml, text))
	const blob = zip.generate({ type: "blob", mimeType: DOCX_CONTENT_TYPE })
	const baseName = sourceFile.name.replace(/\.docx$/i, "")
	return new File([blob], `${baseName}-prepared.docx`, { type: DOCX_CONTENT_TYPE })
}
