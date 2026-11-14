import { afterEach, describe, expect, it, vi } from "vitest"

import { uploadFailure, uploadQuicksignOriginalFile } from "./upload-quicksign-file"

vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_API_BASE_URL: "http://api.test/api" } }))
vi.mock("@/features/appointments/lib/upload-appointment-file", () => ({
	prepareMeetingDocumentPdf: async (file: File) => file,
}))

const ENCRYPTED =
	"This PDF is password-protected or encrypted. Remove the protection, export it as a new PDF and re-upload it."

describe("uploadFailure (QUA-629)", () => {
	it("reads the message and code from the API's wrapped error", () => {
		const error = uploadFailure({
			success: false,
			error: {
				code: "BadRequestException",
				message: ENCRYPTED,
				details: { code: "PDF_ENCRYPTED" },
			},
		})
		expect(error.message).toBe(ENCRYPTED)
		expect(error.code).toBe("PDF_ENCRYPTED")
	})

	it("still reads a flat { message } body, and falls back when there is nothing", () => {
		expect(uploadFailure({ message: "File is too large" }).message).toBe("File is too large")
		expect(uploadFailure({ message: ["a", "b"] }).message).toBe("a, b")
		expect(uploadFailure(null).message).toBe("Upload failed")
		expect(uploadFailure({ error: {} }).message).toBe("Upload failed")
	})
})

describe("uploadQuicksignOriginalFile", () => {
	afterEach(() => vi.unstubAllGlobals())

	it("throws the server's friendly 400 message for a refused PDF, not 'Upload failed'", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(
						JSON.stringify({
							success: false,
							error: {
								code: "BadRequestException",
								message: ENCRYPTED,
								details: { code: "PDF_ENCRYPTED" },
							},
						}),
						{ status: 400, headers: { "content-type": "application/json" } }
					)
			)
		)
		const file = new File([new Uint8Array([37, 80, 68, 70])], "moa.pdf", {
			type: "application/pdf",
		})
		await expect(uploadQuicksignOriginalFile({ file, subOrgId: "org-1" })).rejects.toMatchObject({
			message: ENCRYPTED,
			code: "PDF_ENCRYPTED",
		})
	})
})
