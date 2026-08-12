import { extractDocumentText, resolveDocumentSourceType } from "./document-text-extractor"

describe("resolveDocumentSourceType", () => {
	it("maps the DOCX MIME type to 'docx'", () => {
		expect(
			resolveDocumentSourceType(
				"application/vnd.openxmlformats-officedocument.wordprocessingml.document"
			)
		).toBe("docx")
	})

	it("maps text/markdown to 'markdown'", () => {
		expect(resolveDocumentSourceType("text/markdown")).toBe("markdown")
	})

	it("maps text/plain to 'text'", () => {
		expect(resolveDocumentSourceType("text/plain")).toBe("text")
	})

	it("returns null for an unsupported MIME type", () => {
		expect(resolveDocumentSourceType("application/pdf")).toBeNull()
	})

	it("is case-insensitive", () => {
		expect(resolveDocumentSourceType("TEXT/PLAIN")).toBe("text")
	})
})

describe("extractDocumentText", () => {
	it("returns trimmed plain text as-is for the 'text' source type", async () => {
		const buffer = Buffer.from("  Hello, this is plain text.  \n", "utf-8")
		const result = await extractDocumentText(buffer, "text")
		expect(result).toBe("Hello, this is plain text.")
	})

	it("returns trimmed markdown content as-is for the 'markdown' source type", async () => {
		const buffer = Buffer.from("# Heading\n\nSome **bold** text.\n\n", "utf-8")
		const result = await extractDocumentText(buffer, "markdown")
		expect(result).toBe("# Heading\n\nSome **bold** text.")
	})
})
