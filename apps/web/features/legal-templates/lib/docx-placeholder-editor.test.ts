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
		expect(isValidPlaceholderKey("1client")).toBe(false)
		expect(isValidPlaceholderKey("client-name")).toBe(false)
		expect(isValidPlaceholderKey("")).toBe(false)
	})

	it("detects unique placeholder keys in document text", () => {
		expect(
			detectPlaceholderKeys("{{client_name}} and {{ amount_1 }} and {{client_name}}")
		).toEqual(["client_name", "amount_1"])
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

	it("creates a prepared DOCX file that preserves placeholder text", async () => {
		const sourceFile = new File(["docx"], "Client Intake.docx", {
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
		expect(await prepared.text()).toContain("{{client_name}}")
	})
})
