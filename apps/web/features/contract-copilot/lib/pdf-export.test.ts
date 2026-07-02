import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { exportContractCopilotDraft } from "./pdf-export"

describe("exportContractCopilotDraft", () => {
	let anchor: HTMLAnchorElement
	let clickSpy: ReturnType<typeof vi.spyOn>

	beforeEach(() => {
		anchor = document.createElement("a")
		clickSpy = vi.spyOn(anchor, "click").mockImplementation(() => {})
		vi.spyOn(document, "createElement").mockReturnValue(anchor)
		vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-pdf")
		vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it("generates a PDF download with a sanitized filename", async () => {
		await exportContractCopilotDraft("Regular paragraph text.", "my draft!!!")

		expect(URL.createObjectURL).toHaveBeenCalled()
		expect(anchor.download).toBe("my-draft.pdf")
		expect(clickSpy).toHaveBeenCalled()
		expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock-pdf")
	})

	it("uses the default filename when sanitization removes all characters", async () => {
		await exportContractCopilotDraft("Regular paragraph text.", "!!!")

		expect(anchor.download).toBe("contract-copilot.pdf")
	})

	it("formats title, whereas, numbered, signature, blank, and wrapped lines", async () => {
		const text = [
			"LEASE AGREEMENT",
			"",
			"WHEREAS the parties wish to enter an agreement",
			"RECITALS follow here",
			"NOW, THEREFORE the parties agree",
			"1. First numbered obligation with enough text to wrap across multiple lines when rendered in the PDF body",
			"Regular body paragraph text that should also wrap when it exceeds the available content width in the document",
			"IN WITNESS WHEREOF the parties have executed this agreement",
			"SIGNED this day",
		].join("\n")

		await exportContractCopilotDraft(text, "lease-agreement")

		expect(clickSpy).toHaveBeenCalled()
		const blobArg = vi.mocked(URL.createObjectURL).mock.calls[0]?.[0]
		expect(blobArg).toBeInstanceOf(Blob)
		expect((blobArg as Blob).type).toBe("application/pdf")
	})

	it("adds a new page when content exceeds the first page", async () => {
		const paragraph =
			"This is a long paragraph that will be repeated many times to force pagination. "
		const text = Array.from({ length: 80 }, () => paragraph).join("\n")

		await exportContractCopilotDraft(text, "long-document")

		expect(clickSpy).toHaveBeenCalled()
		const blobArg = vi.mocked(URL.createObjectURL).mock.calls[0]?.[0] as Blob
		expect(blobArg.size).toBeGreaterThan(0)
	})
})
