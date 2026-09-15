import PizZip from "pizzip"

import {
	extractDocxPlaceholderKeys,
	extractDocxPreviewText,
	isDocxFile,
	isDocxMimeType,
	renderDocxTemplate,
} from "./docx-template-utils"

function createDocxFixture(bodyXml: string): Buffer {
	const zip = new PizZip()
	zip.file(
		"[Content_Types].xml",
		'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
	)
	zip
		.folder("_rels")
		?.file(
			".rels",
			'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
		)
	zip
		.folder("word")
		?.file(
			"document.xml",
			`<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyXml}</w:body></w:document>`
		)
	return zip.generate({ type: "nodebuffer", compression: "DEFLATE" })
}

describe("docx-template-utils", () => {
	it("extracts unique placeholder keys", () => {
		const docx = createDocxFixture(
			"<w:p><w:r><w:t>{{client_name}}</w:t></w:r><w:r><w:t>{{client_name}}</w:t></w:r><w:r><w:t>{{amount_1}}</w:t></w:r></w:p>"
		)
		expect(extractDocxPlaceholderKeys(docx)).toEqual(["client_name", "amount_1"])
	})

	it("extracts placeholders split across adjacent Word text runs", () => {
		const docx = createDocxFixture(
			"<w:p><w:r><w:t>{{client_</w:t></w:r><w:r><w:t>name}}</w:t></w:r></w:p>"
		)

		expect(extractDocxPlaceholderKeys(docx)).toEqual(["client_name"])
	})

	it("extracts readable preview text from Word paragraphs", () => {
		const docx = createDocxFixture(
			"<w:p><w:r><w:t>AFFIDAVIT OF DISCREPANCY</w:t></w:r></w:p><w:p><w:r><w:t>I, </w:t></w:r><w:r><w:t>{{client_name}}</w:t></w:r><w:r><w:t>, after sworn.</w:t></w:r></w:p>"
		)

		expect(extractDocxPreviewText(docx)).toBe(
			"AFFIDAVIT OF DISCREPANCY\nI, {{client_name}}, after sworn."
		)
	})

	it("rejects templates with more placeholders than the supported field limit", () => {
		const placeholders = Array.from({ length: 201 }, (_, index) => `{{field_${index}}}`).join("")
		const docx = createDocxFixture(`<w:p><w:r><w:t>${placeholders}</w:t></w:r></w:p>`)

		expect(() => extractDocxPlaceholderKeys(docx)).toThrow("too many placeholders")
	})

	it("rejects oversized Word XML parts before expanding them", () => {
		const docx = createDocxFixture(
			`<w:p><w:r><w:t>${"x".repeat(2 * 1024 * 1024)}</w:t></w:r></w:p>`
		)

		expect(() => extractDocxPlaceholderKeys(docx)).toThrow("too large")
	})

	it("renders placeholders into a valid docx buffer", () => {
		const docx = createDocxFixture("<w:p><w:r><w:t>Hello {{client_name}}</w:t></w:r></w:p>")
		const rendered = renderDocxTemplate({ template: docx, values: { client_name: "Ada" } })
		expect(Buffer.isBuffer(rendered)).toBe(true)
		expect(rendered.length).toBeGreaterThan(100)
	})

	it("rejects malformed docx input", () => {
		expect(() => extractDocxPlaceholderKeys(Buffer.from("not a docx"))).toThrow(
			"Invalid DOCX template"
		)
	})

	it("detects docx files by mime type or extension", () => {
		expect(
			isDocxMimeType("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
		).toBe(true)
		expect(isDocxFile("application/octet-stream", "Letter.docx")).toBe(true)
		expect(isDocxFile("application/pdf", "Letter.pdf")).toBe(false)
	})
})
