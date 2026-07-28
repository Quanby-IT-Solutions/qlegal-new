import Docxtemplater from "docxtemplater"
import PizZip from "pizzip"

const DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const PLACEHOLDER_PATTERN = /{{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*}}/g

export function isDocxMimeType(mimeType: string): boolean {
	return mimeType === DOCX_MIME_TYPE
}

export function extractDocxPlaceholderKeys(buffer: Buffer): string[] {
	try {
		const zip = new PizZip(buffer)
		const keys = new Set<string>()

		for (const fileName of Object.keys(zip.files)) {
			if (!/^word\/(document|header\d+|footer\d+)\.xml$/.test(fileName)) continue
			const xml = zip.file(fileName)?.asText() ?? ""
			for (const match of xml.matchAll(PLACEHOLDER_PATTERN)) {
				const key = match[1]
				if (key) keys.add(key)
			}
		}

		return [...keys]
	} catch {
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
