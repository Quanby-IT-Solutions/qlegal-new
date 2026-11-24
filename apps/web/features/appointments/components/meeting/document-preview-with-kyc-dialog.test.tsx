"use client"

import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DocumentPreviewWithKycDialog } from "./document-preview-with-kyc-dialog"

const { fetchNotarizedPdfBlob } = vi.hoisted(() => ({
	fetchNotarizedPdfBlob: vi.fn(),
}))

vi.mock("@/env", () => ({
	env: { NEXT_PUBLIC_API_BASE_URL: "https://api.test" },
}))

vi.mock("@/core/components/scrollable-pdf-preview", () => ({
	ScrollablePdfPreview: ({ src, title }: { src: string; title: string }) => (
		<div title={title} data-pdf-src={src} role="region" aria-label={title} />
	),
}))

vi.mock("@/features/appointments/lib/open-notarized-pdf", () => ({
	fetchNotarizedPdfBlob,
	downloadNotarizedPdfFromApiUrl: vi.fn(),
	notarizedPdfOpenErrorMessage: () => null,
}))

describe("DocumentPreviewWithKycDialog", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-pdf")
		vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)
		vi.spyOn(window, "open").mockImplementation(() => null)
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue({
				ok: true,
				blob: async () => new Blob(["%PDF"], { type: "application/pdf" }),
			})
		)
		fetchNotarizedPdfBlob.mockResolvedValue(
			new Blob(["%PDF-notarized"], { type: "application/pdf" })
		)
	})

	it("shows the scrollable PDF preview with ENP KYC panel", async () => {
		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				fileObjectId="file_1"
				displayName="Affidavit.pdf"
				description="Review alongside the notary’s government ID."
				kyc={{
					name: "Atty. Reyes",
					governmentIdType: "Philippine National ID",
					front: { url: "https://cdn.example.com/enp-front.jpg" },
					back: null,
				}}
			/>
		)

		expect(window.open).not.toHaveBeenCalled()
		await waitFor(() => {
			expect(screen.getByTitle("Document preview: Affidavit.pdf")).toHaveAttribute(
				"data-pdf-src",
				"blob:mock-pdf"
			)
		})
		expect(screen.getByText("Atty. Reyes")).toBeVisible()
		expect(screen.getByAltText("Atty. Reyes government ID front")).toHaveAttribute(
			"src",
			"https://cdn.example.com/enp-front.jpg"
		)
	})

	it("shows the scrollable PDF preview with client KYC panel for ENP preview", async () => {
		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				fileObjectId="file_1"
				displayName="Affidavit.pdf"
				description="Review the document alongside the client’s government ID."
				kyc={{
					name: "Jane Client",
					governmentIdType: "Driver's License",
					front: { url: "https://cdn.example.com/client-front.jpg" },
					back: null,
				}}
			/>
		)

		expect(window.open).not.toHaveBeenCalled()
		await waitFor(() => {
			expect(screen.getByTitle("Document preview: Affidavit.pdf")).toHaveAttribute(
				"data-pdf-src",
				"blob:mock-pdf"
			)
		})
		expect(screen.getByText("Jane Client")).toBeVisible()
		expect(screen.getByAltText("Jane Client government ID front")).toHaveAttribute(
			"src",
			"https://cdn.example.com/client-front.jpg"
		)
	})

	it("renders PDF-only when kyc is null", async () => {
		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				fileObjectId="file_1"
				displayName="Affidavit.pdf"
				description="Review the uploaded document."
				kyc={null}
			/>
		)

		await waitFor(() => {
			expect(screen.getByTitle("Document preview: Affidavit.pdf")).toBeInTheDocument()
		})
		expect(screen.queryByText(/government ID/i)).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Download PDF" })).not.toBeInTheDocument()
	})

	it("loads sealed notarized PDF via pdfSourceUrl with ENP KYC (no window.open)", async () => {
		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				pdfSourceUrl="https://api.test/v1/sessions/meetings/m1/documents/f1/notarized-pdf"
				downloadPdfSourceUrl="https://api.test/v1/sessions/meetings/m1/documents/f1/notarized-pdf?download=1"
				downloadFilename="Affidavit-notarized.pdf"
				displayName="Affidavit.pdf"
				description="Review the notarized document alongside the notary’s government ID."
				kyc={{
					name: "Atty. Reyes",
					governmentIdType: "Philippine National ID",
					front: { url: "https://cdn.example.com/enp-front.jpg" },
					back: null,
				}}
			/>
		)

		expect(window.open).not.toHaveBeenCalled()
		await waitFor(() => {
			expect(fetchNotarizedPdfBlob).toHaveBeenCalledWith(
				"https://api.test/v1/sessions/meetings/m1/documents/f1/notarized-pdf",
				{ bypassCache: true }
			)
			expect(screen.getByTitle("Document preview: Affidavit.pdf")).toHaveAttribute(
				"data-pdf-src",
				"blob:mock-pdf"
			)
		})
		expect(screen.getByText("Atty. Reyes")).toBeVisible()
	})
})
