import { describe, expect, it, vi } from "vitest"
import PizZip from "pizzip"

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
		expect(
			detectPlaceholderKeys("{{client_name}} and {{ amount_1 }} and {{client_name}}")
		).toEqual(["client_name", "amount_1"])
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
		sourceZip.file("word/document.xml", "original document")
		sourceZip.file("word/styles.xml", "custom-style")
		const sourceFile = new File(
			[sourceZip.generate({ type: "blob" })],
			"Client Intake.docx",
			{
			type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			}
		)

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
		expect(preparedZip.file("word/document.xml")?.asText()).toContain(
			"{{client_name}}"
		)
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
