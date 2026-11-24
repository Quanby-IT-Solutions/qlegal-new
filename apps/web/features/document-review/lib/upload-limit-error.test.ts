import { describe, expect, it } from "vitest"

import { isUploadSizeLimitError } from "./upload-limit-error"

describe("isUploadSizeLimitError", () => {
	it("matches local size-limit errors", () => {
		expect(isUploadSizeLimitError("Adding a.pdf would exceed the 25 MB total limit.")).toBe(true)
		expect(isUploadSizeLimitError("Total upload size cannot exceed 25 MB.")).toBe(true)
		expect(isUploadSizeLimitError("File must be 25MB or smaller.")).toBe(true)
		expect(isUploadSizeLimitError("PDF is larger than 25MB after optimization.")).toBe(true)
	})

	it("does not match firm pairing or other API errors", () => {
		expect(
			isUploadSizeLimitError(
				"Notarization for this law firm is limited to the firm's notaries and invited clients. Ask the firm admin for an invite."
			)
		).toBe(false)
		expect(isUploadSizeLimitError("File upload rate limit exceeded. Try again later.")).toBe(false)
		expect(isUploadSizeLimitError("Selected notary is not certified")).toBe(false)
	})
})
