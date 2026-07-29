const DOCX_CONTENT_TYPE =
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document"

export const PLACEHOLDER_KEY_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,79}$/

export function isValidPlaceholderKey(key: string) {
	return PLACEHOLDER_KEY_PATTERN.test(key.trim())
}

export function placeholderToken(key: string) {
	return `{{${key.trim()}}}`
}

export function detectPlaceholderKeys(text: string) {
	const keys = new Set<string>()
	for (const match of text.matchAll(/\{\{\s*([a-zA-Z][a-zA-Z0-9_]{0,79})\s*\}\}/g)) {
		if (match[1]) keys.add(match[1])
	}
	return [...keys]
}

export async function extractDocxText(file: File) {
	const mammoth = await import("mammoth")
	const result = await mammoth.default.extractRawText({ arrayBuffer: await file.arrayBuffer() })
	return result.value.trim()
}

function escapeXml(value: string) {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;")
}

function createDocumentXml(text: string) {
	const paragraphs = text
		.split(/\r?\n/)
		.map(line => line.trim())
		.filter(Boolean)
		.map(line => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`)
		.join("")
	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
}

export async function createPreparedDocxFile({
	sourceFile,
	text,
}: {
	sourceFile: File
	text: string
}) {
	const { default: PizZip } = await import("pizzip")
	const zip = new PizZip()
	zip.file(
		"[Content_Types].xml",
		`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
	)
	zip.folder("_rels")?.file(
		".rels",
		`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
	)
	zip.folder("word")?.file("document.xml", createDocumentXml(text))
	const blob = zip.generate({ type: "blob", mimeType: DOCX_CONTENT_TYPE })
	const baseName = sourceFile.name.replace(/\.docx$/i, "")
	return new File([blob], `${baseName}-prepared.docx`, { type: DOCX_CONTENT_TYPE })
}
