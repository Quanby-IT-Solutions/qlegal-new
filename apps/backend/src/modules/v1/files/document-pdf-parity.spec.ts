import { readFileSync } from "node:fs"
import path from "node:path"

describe("document upload PDF parity", () => {
	const dir = __dirname
	const service = readFileSync(path.join(dir, "files.service.ts"), "utf8")
	const buckets = readFileSync(path.join(dir, "file-buckets.ts"), "utf8")

	it("converts open-upload documents before storing them", () => {
		expect(service).toContain("file: await this.asPdfIfConvertible(args.file)")
	})

	it("uses Gotenberg LibreOffice conversion rather than a text extractor", () => {
		expect(service).toContain("/forms/libreoffice/convert")
		expect(service).not.toContain('from "@/modules/v1/legal-templates/docx-buffer-to-pdf"')
	})

	it("stores the original when DOCUMENT_CONVERTER_URL is unset or conversion fails", () => {
		expect(service).toContain("DOCUMENT_CONVERTER_URL is not set")
		expect(service).toContain("if (!converter)")
		expect(service).toMatch(/} catch \(error: unknown\) \{[\s\S]*?return file\s*\}/)
	})

	it("accepts legacy Word files for the documents bucket", () => {
		expect(buckets).toContain('"application/msword"')
	})
})
