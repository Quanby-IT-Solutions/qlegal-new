import { beforeEach, describe, expect, it, vi } from "vitest"

import { defaultCopyRequestVerification } from "@/features/legal-templates/types"

import { uploadCopyRequestSessionDocument } from "./copy-request-session-document"
import type { NotarizationDocumentDetails } from "./notarization-request-details"

vi.mock("@/features/appointments/lib/upload-appointment-file", () => ({
	uploadDocumentReviewFile: vi.fn(async () => ({ fileObjectId: "letter-file-1" })),
	uploadOpenDocumentFile: vi.fn(async () => ({ fileObjectId: "letter-file-open" })),
}))

vi.mock("@/features/legal-templates/lib/copy-request-verification-pdf", async importOriginal => {
	const actual =
		await importOriginal<typeof import("@/features/legal-templates/lib/copy-request-verification-pdf")>()
	return {
		...actual,
		buildCopyRequestVerificationPdfBytes: vi.fn(async () => new Uint8Array([0x25, 0x50, 0x44, 0x46])),
		copyRequestVerificationPdfFile: vi.fn(
			() => new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "Copy Request Verification.pdf", {
				type: "application/pdf",
			})
		),
	}
})

import { uploadDocumentReviewFile, uploadOpenDocumentFile } from "@/features/appointments/lib/upload-appointment-file"

const filledDetails = (): NotarizationDocumentDetails => ({
	purposeOfNotarization: "Due diligence",
	documentTypeSelection: "deed_of_absolute_sale",
	customDocumentType: "",
	notarizationType: "copy_certification",
	copyRequestVerification: {
		...defaultCopyRequestVerification,
		dateOfRequest: "4 November 2026",
		requestingPartyName: "Ana Cruz",
		enpName: "Atty. Simon Simone",
		purpose: "Due diligence",
	},
})

describe("uploadCopyRequestSessionDocument", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("returns null for non-copy-request notarization types", async () => {
		await expect(
			uploadCopyRequestSessionDocument({
				details: { ...filledDetails(), notarizationType: "acknowledgment" },
				notaryId: "enp-1",
			})
		).resolves.toBeNull()
		expect(uploadDocumentReviewFile).not.toHaveBeenCalled()
	})

	it("uploads the letter PDF for the locked ENP so REN/IEN use that file", async () => {
		await expect(
			uploadCopyRequestSessionDocument({
				details: filledDetails(),
				notaryId: "enp-1",
			})
		).resolves.toEqual({
			fileObjectId: "letter-file-1",
			displayName: "Copy Request Verification.pdf",
		})
		expect(uploadDocumentReviewFile).toHaveBeenCalledWith(
			expect.objectContaining({
				notaryId: "enp-1",
				file: expect.any(File),
			})
		)
	})

	it("uses open-pool upload when no ENP is selected yet", async () => {
		await expect(
			uploadCopyRequestSessionDocument({
				details: filledDetails(),
				notaryId: null,
			})
		).resolves.toEqual({
			fileObjectId: "letter-file-open",
			displayName: "Copy Request Verification.pdf",
		})
		expect(uploadOpenDocumentFile).toHaveBeenCalled()
	})
})
