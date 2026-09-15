import PizZip from "pizzip"
import { describe, expect, it, vi } from "vitest"

import {
	createPreparedDocxFile,
	detectPlaceholderKeys,
	extractDocxText,
	isValidPlaceholderKey,
	placeholderToken,
} from "./docx-placeholder-editor"

vi.mock("mammoth", () => ({
	default: {
		extractRawText: vi.fn().mockResolvedValue({ value: "Hello {{client_name}}" }),
	},
}))

describe("docx-placeholder-editor", () => {
	it("validates placeholder keys with the backend-compatible shape", () => {
		expect(isValidPlaceholderKey("client_name")).toBe(true)
		expect(isValidPlaceholderKey("client1")).toBe(true)
		expect(isValidPlaceholderKey(`client_${"x".repeat(80)}`)).toBe(true)
		expect(isValidPlaceholderKey("1client")).toBe(false)
		expect(isValidPlaceholderKey("client-name")).toBe(false)
		expect(isValidPlaceholderKey("")).toBe(false)
	})

	it("detects unique placeholder keys in document text", () => {
		expect(detectPlaceholderKeys("{{client_name}} and {{ amount_1 }} and {{client_name}}")).toEqual(
			["client_name", "amount_1"]
		)
		expect(detectPlaceholderKeys(`{{client_${"x".repeat(80)}}}`)).toEqual([
			`client_${"x".repeat(80)}`,
		])
	})

	it("formats placeholder tokens", () => {
		expect(placeholderToken("client_name")).toBe("{{client_name}}")
	})

	it("extracts DOCX text through mammoth", async () => {
		const file = new File(["docx"], "template.docx", {
			type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		})

		await expect(extractDocxText(file)).resolves.toBe("Hello {{client_name}}")
	})

	it("creates a prepared DOCX file that preserves the source package", async () => {
		const sourceZip = new PizZip()
		sourceZip.file("[Content_Types].xml", "content types")
		sourceZip.file(
			"word/document.xml",
			'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Original clause</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr></w:body></w:document>'
		)
		sourceZip.file("word/styles.xml", "custom-style")
		const sourceFile = new File([sourceZip.generate({ type: "blob" })], "Client Intake.docx", {
			type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		})

		const prepared = await createPreparedDocxFile({
			sourceFile,
			text: "Hello {{client_name}}\nSecond paragraph",
		})

		expect(prepared.name).toBe("Client Intake-prepared.docx")
		expect(prepared.type).toBe(
			"application/vnd.openxmlformats-officedocument.wordprocessingml.document"
		)

		const preparedZip = new PizZip(await prepared.arrayBuffer())
		expect(preparedZip.file("word/styles.xml")?.asText()).toBe("custom-style")
		const preparedDocument = preparedZip.file("word/document.xml")?.asText() ?? ""
		expect(preparedDocument).toContain("Hello {{client_name}}")
		expect(preparedDocument).toContain("Second paragraph")
		expect(preparedDocument).toContain('<w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr>')
	})

	it("writes edited document text back into the DOCX body so new placeholders stay inline", async () => {
		const sourceZip = new PizZip()
		sourceZip.file(
			"word/document.xml",
			'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Client name</w:t></w:r></w:p><w:p><w:r><w:t>Closing clause</w:t></w:r></w:p><w:sectPr/></w:body></w:document>'
		)
		const sourceFile = new File([sourceZip.generate({ type: "blob" })], "inline.docx", {
			type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		})

		const prepared = await createPreparedDocxFile({
			sourceFile,
			text: "Client {{client_name}} name\nClosing clause",
		})

		const preparedDocument =
			new PizZip(await prepared.arrayBuffer()).file("word/document.xml")?.asText() ?? ""
		expect(preparedDocument).toContain("Client {{client_name}} name")
		expect(preparedDocument).not.toContain(
			'<w:p><w:r><w:t xml:space="preserve">{{client_name}}</w:t></w:r></w:p>'
		)
	})

	it("rewrites the source document body from edited placeholder text", async () => {
		const sourceDocument =
			'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Original {{client_name}}</w:t></w:r></w:p><w:sectPr/></w:body></w:document>'
		const sourceZip = new PizZip()
		sourceZip.file("word/document.xml", sourceDocument)
		const sourceFile = new File([sourceZip.generate({ type: "blob" })], "unchanged.docx", {
			type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		})

		const prepared = await createPreparedDocxFile({
			sourceFile,
			text: "{{client_name}}",
		})

		const preparedDocument =
			new PizZip(await prepared.arrayBuffer()).file("word/document.xml")?.asText() ?? ""
		expect(preparedDocument).toContain('<w:t xml:space="preserve">{{client_name}}</w:t>')
		expect(preparedDocument).toContain("<w:sectPr/>")
		expect(preparedDocument).not.toContain("Original {{client_name}}")
	})

	it("normalizes placeholders split across Word text runs when preparing edited text", async () => {
		const sourceDocument =
			'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>{{client</w:t></w:r><w:r><w:t>_name}}</w:t></w:r></w:p><w:sectPr/></w:body></w:document>'
		const sourceZip = new PizZip()
		sourceZip.file("word/document.xml", sourceDocument)
		const sourceFile = new File([sourceZip.generate({ type: "blob" })], "split.docx", {
			type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		})

		const prepared = await createPreparedDocxFile({
			sourceFile,
			text: "{{client_name}}",
		})

		const preparedDocument =
			new PizZip(await prepared.arrayBuffer()).file("word/document.xml")?.asText() ?? ""
		expect(preparedDocument).toContain('<w:t xml:space="preserve">{{client_name}}</w:t>')
		expect(preparedDocument).toContain("<w:sectPr/>")
		expect(preparedDocument).not.toContain("{{client</w:t>")
	})

	it("throws when the source DOCX has no document part", async () => {
		const sourceZip = new PizZip()
		sourceZip.file("word/styles.xml", "custom-style")
		const sourceFile = new File([sourceZip.generate({ type: "blob" })], "missing.docx", {
			type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		})

		await expect(
			createPreparedDocxFile({ sourceFile, text: "Hello {{client_name}}" })
		).rejects.toThrow("word/document.xml")
	})
})
