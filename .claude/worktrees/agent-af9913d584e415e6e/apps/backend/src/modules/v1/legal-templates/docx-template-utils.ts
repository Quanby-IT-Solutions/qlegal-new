import Docxtemplater from "docxtemplater"
import PizZip from "pizzip"

const DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const PLACEHOLDER_PATTERN = /{{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*}}/g
const LEGAL_TEMPLATE_FIELD_LIMIT = 200
const WORD_XML_PART_PATTERN = /^word\/(document|header\d+|footer\d+)\.xml$/
const WORD_PARAGRAPH_PATTERN = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g
const WORD_TEXT_PATTERN = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g
const MAX_DOCX_ARCHIVE_BYTES = 10 * 1024 * 1024
const MAX_DOCX_ARCHIVE_ENTRIES = 1_000
const MAX_WORD_XML_PARTS = 50
const MAX_WORD_XML_PART_BYTES = 2 * 1024 * 1024
const MAX_WORD_XML_TOTAL_BYTES = 8 * 1024 * 1024

type PizZipFileWithSize = PizZip.ZipObject & {
	_data?: { uncompressedSize?: number }
}

export function isDocxMimeType(mimeType: string): boolean {
	return mimeType.trim().toLowerCase() === DOCX_MIME_TYPE
}

export function isDocxFile(mimeType: string, fileName?: string | null): boolean {
	if (isDocxMimeType(mimeType)) return true
	const normalizedName = fileName?.trim().toLowerCase() ?? ""
	return normalizedName.endsWith(".docx")
}

function collectPlaceholderKeys(text: string, keys: Set<string>): void {
	for (const match of text.matchAll(PLACEHOLDER_PATTERN)) {
		const key = match[1]
		if (!key) continue
		keys.add(key)
		if (keys.size > LEGAL_TEMPLATE_FIELD_LIMIT) {
			throw new Error(
				`DOCX template contains too many placeholders (maximum ${LEGAL_TEMPLATE_FIELD_LIMIT})`
			)
		}
	}
}

function decodeXmlText(text: string): string {
	return text
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&quot;", '"')
		.replaceAll("&apos;", "'")
		.replaceAll("&amp;", "&")
}

function extractWordText(xml: string): string {
	return [...xml.matchAll(WORD_TEXT_PATTERN)].map(match => decodeXmlText(match[1] ?? "")).join("")
}

function extractPlaceholdersFromWordXml(xml: string, keys: Set<string>): void {
	let foundParagraph = false
	for (const paragraph of xml.matchAll(WORD_PARAGRAPH_PATTERN)) {
		foundParagraph = true
		collectPlaceholderKeys(extractWordText(paragraph[1] ?? ""), keys)
	}

	if (!foundParagraph) collectPlaceholderKeys(extractWordText(xml), keys)
}

function assertWordXmlPartSize(file: PizZipFileWithSize, totalSize: number): number {
	const uncompressedSize = file._data?.uncompressedSize
	if (typeof uncompressedSize !== "number" || uncompressedSize < 0) {
		throw new Error("DOCX template contains an invalid Word XML part")
	}
	if (uncompressedSize > MAX_WORD_XML_PART_BYTES) {
		throw new Error("DOCX template Word XML part is too large")
	}
	if (totalSize + uncompressedSize > MAX_WORD_XML_TOTAL_BYTES) {
		throw new Error("DOCX template Word XML content is too large")
	}
	return totalSize + uncompressedSize
}

export function extractDocxPlaceholderKeys(buffer: Buffer): string[] {
	try {
		if (buffer.length > MAX_DOCX_ARCHIVE_BYTES) {
			throw new Error("DOCX template archive is too large")
		}
		const zip = new PizZip(buffer)
		const fileNames = Object.keys(zip.files)
		if (fileNames.length > MAX_DOCX_ARCHIVE_ENTRIES) {
			throw new Error("DOCX template contains too many archive entries")
		}
		const wordXmlFiles = fileNames.filter(fileName => WORD_XML_PART_PATTERN.test(fileName))
		if (wordXmlFiles.length > MAX_WORD_XML_PARTS) {
			throw new Error("DOCX template contains too many Word XML parts")
		}
		const keys = new Set<string>()
		let totalWordXmlSize = 0

		for (const fileName of wordXmlFiles) {
			const file = zip.file(fileName) as PizZipFileWithSize | null
			if (!file) continue
			totalWordXmlSize = assertWordXmlPartSize(file, totalWordXmlSize)
			extractPlaceholdersFromWordXml(file.asText(), keys)
		}

		return [...keys]
	} catch (error) {
		if (error instanceof Error && error.message.startsWith("DOCX template")) throw error
		throw new Error("Invalid DOCX template")
	}
}

export function extractDocxPreviewText(buffer: Buffer): string {
	try {
		if (buffer.length > MAX_DOCX_ARCHIVE_BYTES) {
			throw new Error("DOCX template archive is too large")
		}
		const zip = new PizZip(buffer)
		const fileNames = Object.keys(zip.files)
		if (fileNames.length > MAX_DOCX_ARCHIVE_ENTRIES) {
			throw new Error("DOCX template contains too many archive entries")
		}
		const documentFile = zip.file("word/document.xml") as PizZipFileWithSize | null
		if (!documentFile) throw new Error("DOCX template document body is missing")
		assertWordXmlPartSize(documentFile, 0)

		const paragraphs = [...documentFile.asText().matchAll(WORD_PARAGRAPH_PATTERN)]
			.map(paragraph => extractWordText(paragraph[1] ?? "").trim())
			.filter(Boolean)
		return paragraphs.join("\n")
	} catch (error) {
		if (error instanceof Error && error.message.startsWith("DOCX template")) throw error
		throw new Error("Invalid DOCX template")
	}
}

export function renderDocxTemplate(input: {
	template: Buffer
	values: Record<string, unknown>
}): Buffer {
	try {
		const zip = new PizZip(input.template)
		const doc = new Docxtemplater(zip, {
			delimiters: { start: "{{", end: "}}" },
			paragraphLoop: true,
			linebreaks: true,
			nullGetter: () => "",
		})

		doc.render(input.values)
		return doc.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" })
	} catch {
		throw new Error("Unable to render DOCX template")
	}
}
