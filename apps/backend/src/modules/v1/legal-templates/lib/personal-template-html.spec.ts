import PizZip from "pizzip"

import {
	convertDocxToPersonalTemplateHtml,
	hasVisibleContent,
	isDocxUpload,
	sanitizePersonalTemplateHtml,
} from "./personal-template-html"

describe("sanitizePersonalTemplateHtml", () => {
	it("keeps what the editor produces", () => {
		const html =
			'<h2 style="text-align:center">DEED OF SALE</h2><p><strong>Seller</strong>, <em>of legal age</em>, <u>single</u></p><ul><li>one</li></ul><table><tbody><tr><td colspan="2">cell</td></tr></tbody></table>'
		expect(sanitizePersonalTemplateHtml(html)).toBe(html)
	})

	it("strips scripts, event handlers and javascript links", () => {
		const html =
			'<p onclick="steal()">Hi<script>alert(1)</script></p><a href="javascript:alert(1)">x</a><img src="x" onerror="alert(1)">'
		const clean = sanitizePersonalTemplateHtml(html)
		expect(clean).not.toMatch(/script|onclick|onerror|javascript:/i)
		expect(clean).toContain("<p>Hi</p>")
	})

	it("keeps only text alignment from inline styles", () => {
		expect(
			sanitizePersonalTemplateHtml(
				'<p style="text-align: justify; position: fixed; background: url(x)">x</p>'
			)
		).toBe('<p style="text-align:justify">x</p>')
	})

	it("allows inlined images but not other data URIs", () => {
		expect(sanitizePersonalTemplateHtml('<img src="data:image/png;base64,AAAA" />')).toContain(
			'src="data:image/png;base64,AAAA"'
		)
		expect(sanitizePersonalTemplateHtml('<a href="data:text/html,hi">x</a>')).not.toContain("data:")
	})

	it("opens links in a new tab without handing over the opener", () => {
		expect(sanitizePersonalTemplateHtml('<a href="https://example.com">x</a>')).toBe(
			'<a href="https://example.com" rel="noopener noreferrer" target="_blank">x</a>'
		)
	})
})

describe("image placement", () => {
	it("keeps Word-style image placement", () => {
		const behind =
			'<img src="data:image/png;base64,AA" style="position:absolute;left:-12px;top:40px;z-index:-1" />'
		const wrapped =
			'<img src="data:image/png;base64,AA" style="float:right;margin:0px 0px 6px 12px" />'

		expect(sanitizePersonalTemplateHtml(behind)).toBe(
			'<img src="data:image/png;base64,AA" style="position:absolute;left:-12px;top:40px;z-index:-1" />'
		)
		expect(sanitizePersonalTemplateHtml(wrapped)).toBe(
			'<img src="data:image/png;base64,AA" style="float:right;margin:0px 0px 6px 12px" />'
		)
	})

	it("drops any other image styling", () => {
		const html = sanitizePersonalTemplateHtml(
			'<img src="data:image/png;base64,AA" style="position:fixed;top:0;left:0;z-index:9999;width:100vw;background:url(https://evil.test)" />'
		)

		expect(html).toBe('<img src="data:image/png;base64,AA" />')
	})
})

describe("hasVisibleContent", () => {
	it("is false for empty paragraphs", () => {
		expect(hasVisibleContent("<p></p><p>&nbsp;</p><p> </p>")).toBe(false)
	})

	it("is true for text, tables or images", () => {
		expect(hasVisibleContent("<p>x</p>")).toBe(true)
		expect(hasVisibleContent("<table><tr><td></td></tr></table>")).toBe(true)
		expect(hasVisibleContent('<img src="data:image/png;base64,AA" />')).toBe(true)
	})
})

describe("isDocxUpload", () => {
	it("accepts the DOCX mime type or a .docx name", () => {
		expect(
			isDocxUpload({
				mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
				fileName: "deed",
			})
		).toBe(true)
		expect(isDocxUpload({ mime: "application/octet-stream", fileName: "Deed.DOCX" })).toBe(true)
		expect(isDocxUpload({ mime: "application/pdf", fileName: "deed.pdf" })).toBe(false)
	})
})

function createDocx(bodyXml: string): Buffer {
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

describe("convertDocxToPersonalTemplateHtml", () => {
	// Mammoth parses each fixture twice. Under a full-suite run that exceeds Jest's 5s default.
	jest.setTimeout(20_000)

	it("turns a Word document into editable HTML", async () => {
		const html = await convertDocxToPersonalTemplateHtml(
			createDocx(
				'<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>DEED OF SALE</w:t></w:r></w:p>' +
					'<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Seller </w:t></w:r>' +
					'<w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>Juan</w:t></w:r></w:p>' +
					"<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Lot</w:t></w:r></w:p></w:tc>" +
					"<w:tc><w:p><w:r><w:t>12</w:t></w:r></w:p></w:tc></w:tr></w:tbl>"
			)
		)

		expect(html).toContain("<h1>DEED OF SALE</h1>")
		expect(html).toContain("<strong>Seller </strong>")
		expect(html).toContain("<u>Juan</u>")
		expect(html).toMatch(/<td><p>Lot<\/p><\/td><td><p>12<\/p><\/td>/)
	})

	it("keeps paragraph alignment, first-line and hanging indents, and blank lines", async () => {
		const html = await convertDocxToPersonalTemplateHtml(
			createDocx(
				'<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>TITLE</w:t></w:r></w:p>' +
					"<w:p/>" +
					'<w:p><w:pPr><w:jc w:val="both"/><w:ind w:firstLine="720"/></w:pPr><w:r><w:t>Body</w:t></w:r></w:p>' +
					'<w:p><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:r><w:t>Item</w:t></w:r></w:p>'
			)
		)

		expect(html).toBe(
			'<p style="text-align:center">TITLE</p><p></p>' +
				'<p style="text-align:justify;text-indent:36pt">Body</p>' +
				'<p style="text-indent:-18pt;margin-left:36pt">Item</p>'
		)
	})

	it("keeps Word's header rows as ordinary cells instead of bold, centered headers", async () => {
		const html = await convertDocxToPersonalTemplateHtml(
			createDocx(
				"<w:tbl><w:tr><w:trPr><w:tblHeader/></w:trPr><w:tc><w:p><w:r><w:t>Whole page</w:t></w:r></w:p></w:tc></w:tr></w:tbl>"
			)
		)

		expect(html).not.toContain("<th")
		expect(html).toContain("<td><p>Whole page</p></td>")
	})

	it("marks tables Word draws without borders, and keeps bordered ones", async () => {
		const cell = "<w:tr><w:tc><w:p><w:r><w:t>x</w:t></w:r></w:p></w:tc></w:tr>"
		const html = await convertDocxToPersonalTemplateHtml(
			createDocx(
				`<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single"/><w:bottom w:val="single"/></w:tblBorders></w:tblPr>${cell}</w:tbl>` +
					`<w:tbl><w:tblPr><w:tblBorders><w:top w:val="nil"/><w:bottom w:val="none"/></w:tblBorders></w:tblPr>${cell}</w:tbl>` +
					`<w:tbl>${cell}</w:tbl>`
			)
		)

		const tables = html.match(/<table[^>]*>/g)
		expect(tables).toEqual([
			"<table>",
			'<table class="pt-borderless">',
			'<table class="pt-borderless">',
		])
	})

	it("keeps markup typed into the document as text, never as HTML", async () => {
		const html = await convertDocxToPersonalTemplateHtml(
			createDocx("<w:p><w:r><w:t>&lt;script&gt;alert(1)&lt;/script&gt;</w:t></w:r></w:p>")
		)

		expect(html).toBe("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>")
	})
})
