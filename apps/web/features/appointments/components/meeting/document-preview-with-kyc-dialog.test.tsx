"use client"

import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DocumentPreviewWithKycDialog } from "./document-preview-with-kyc-dialog"

const { fetchNotarizedPdfBlob, getNotarizedPdfDocumentPassword, inspectPdfPageSize } = vi.hoisted(
	() => ({
		fetchNotarizedPdfBlob: vi.fn(),
		getNotarizedPdfDocumentPassword: vi.fn(() => null as string | null),
		inspectPdfPageSize: vi.fn(),
	})
)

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
	getNotarizedPdfDocumentPassword,
	downloadNotarizedPdfFromApiUrl: vi.fn(),
	notarizedPdfOpenErrorMessage: () => null,
	notifyNotarizedPdfOpenFailure: vi.fn(),
}))

vi.mock("./password-unlocked-pdf-preview", () => ({
	PasswordUnlockedPdfPreview: ({ title }: { title: string }) => (
		<div data-testid="unlocked-pdf-preview">{title}</div>
	),
}))

vi.mock("@/features/appointments/lib/pdf-page-size", () => ({ inspectPdfPageSize }))

describe("DocumentPreviewWithKycDialog", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		inspectPdfPageSize.mockResolvedValue(null)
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
		expect(screen.getByRole("button", { name: "Download PDF" })).toBeInTheDocument()
	})

	it("loads sealed notarized PDF via pdfSourceUrl with auto-unlock and ENP KYC (no window.open)", async () => {
		fetchNotarizedPdfBlob.mockResolvedValue(
			new Blob(["%PDF-1.7\n/Encrypt 9 0 R\n"], { type: "application/pdf" })
		)

		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				pdfSourceUrl="https://api.test/v1/sessions/meetings/m1/documents/f1/notarized-pdf"
				downloadPdfSourceUrl="https://api.test/v1/sessions/meetings/m1/documents/f1/notarized-pdf?download=1"
				downloadFilename="Affidavit-notarized.pdf"
				documentPassword="seal-secret"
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
				{ bypassCache: true, maxAttempts: 1, timeoutMs: 45_000 }
			)
			expect(screen.getByTestId("unlocked-pdf-preview")).toHaveTextContent("Affidavit.pdf")
		})
		expect(screen.queryByText("Password required")).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Document password")).not.toBeInTheDocument()
		expect(screen.getByText("Atty. Reyes")).toBeVisible()
	})

	it("loads a meeting KYC image through the API as a blob", async () => {
		const contentUrl = "https://api.test/v1/sessions/meetings/m1/client-kyc-id/content?side=front"

		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				fileObjectId="file_1"
				displayName="Affidavit.pdf"
				description="Review the document alongside the client’s government ID."
				kyc={{
					name: "Jane Client",
					governmentIdType: "Philippine Passport",
					front: { url: contentUrl },
					back: null,
				}}
			/>
		)

		await waitFor(() => {
			expect(screen.getByAltText("Jane Client government ID front")).toHaveAttribute(
				"src",
				"blob:mock-pdf"
			)
		})
		expect(fetch).toHaveBeenCalledWith(
			contentUrl,
			expect.objectContaining({ credentials: "include" })
		)
	})

	it("shows a clear unlock message instead of a blank preview for password-protected uploads", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue({
				ok: true,
				blob: async () => new Blob(["%PDF-1.7\n/Encrypt 9 0 R\n"], { type: "application/pdf" }),
			})
		)

		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				fileObjectId="file_1"
				displayName="Notarized-Affidavit-notarized.pdf"
				description="Review the uploaded document."
				kyc={null}
			/>
		)

		await waitFor(() => {
			expect(screen.getByText(/password-protected or encrypted/i)).toBeVisible()
		})
		expect(screen.getByText(/re-upload an unlocked PDF/i)).toBeVisible()
		expect(
			screen.queryByTitle("Document preview: Notarized-Affidavit-notarized.pdf")
		).not.toBeInTheDocument()
	})

	it("shows the encrypted-preview message for sealed PDFs with no known password", async () => {
		getNotarizedPdfDocumentPassword.mockReturnValue(null)
		fetchNotarizedPdfBlob.mockResolvedValue(
			new Blob(["%PDF-1.7\n/Encrypt 9 0 R\n"], { type: "application/pdf" })
		)

		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				pdfSourceUrl="https://api.test/v1/sessions/meetings/m1/documents/f1/notarized-pdf"
				displayName="Affidavit.pdf"
				description="Review the notarized document."
				kyc={null}
			/>
		)

		await waitFor(() => {
			expect(screen.getByText(/password-protected or encrypted/i)).toBeVisible()
		})
		expect(screen.queryByText("Password required")).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Document password")).not.toBeInTheDocument()
		expect(screen.queryByTestId("unlocked-pdf-preview")).not.toBeInTheDocument()
	})

	it("auto-unlocks legacy sealed PDFs when the password is already known", async () => {
		getNotarizedPdfDocumentPassword.mockReturnValue("seal-secret")
		fetchNotarizedPdfBlob.mockResolvedValue(
			new Blob(["%PDF-1.7\n/Encrypt 9 0 R\n"], { type: "application/pdf" })
		)

		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				pdfSourceUrl="https://api.test/v1/sessions/meetings/m1/documents/f1/notarized-pdf"
				displayName="Affidavit.pdf"
				description="Review the notarized document."
				kyc={null}
			/>
		)

		await waitFor(() => {
			expect(screen.getByTestId("unlocked-pdf-preview")).toHaveTextContent("Affidavit.pdf")
		})
		expect(screen.queryByText("Password required")).not.toBeInTheDocument()
	})

	it("auto-unlocks using the documentPassword prop without a prompt", async () => {
		getNotarizedPdfDocumentPassword.mockReturnValue(null)
		fetchNotarizedPdfBlob.mockResolvedValue(
			new Blob(["%PDF-1.7\n/Encrypt 9 0 R\n"], { type: "application/pdf" })
		)

		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				pdfSourceUrl="https://api.test/v1/sessions/meetings/m1/documents/f1/notarized-pdf"
				documentPassword="from-signers-api"
				displayName="Affidavit.pdf"
				description="Review the notarized document."
				kyc={null}
			/>
		)

		await waitFor(() => {
			expect(screen.getByTestId("unlocked-pdf-preview")).toHaveTextContent("Affidavit.pdf")
		})
		expect(screen.queryByText("Password required")).not.toBeInTheDocument()
	})

	it("opens unencrypted sealed PDFs directly even when a legacy password prop is present", async () => {
		getNotarizedPdfDocumentPassword.mockReturnValue(null)
		fetchNotarizedPdfBlob.mockResolvedValue(
			new Blob(["%PDF-1.7\nplain sealed bytes"], { type: "application/pdf" })
		)

		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				pdfSourceUrl="https://api.test/v1/sessions/meetings/m1/documents/f1/notarized-pdf"
				documentPassword="from-signers-api"
				displayName="Affidavit.pdf"
				description="Review the notarized document."
				kyc={null}
			/>
		)

		await waitFor(() => {
			expect(fetchNotarizedPdfBlob).toHaveBeenCalledWith(
				"https://api.test/v1/sessions/meetings/m1/documents/f1/notarized-pdf",
				{ bypassCache: true, maxAttempts: 1, timeoutMs: 45_000 }
			)
			expect(screen.getByTitle("Document preview: Affidavit.pdf")).toHaveAttribute(
				"data-pdf-src",
				"blob:mock-pdf"
			)
		})
		expect(screen.queryByTestId("unlocked-pdf-preview")).not.toBeInTheDocument()
		expect(screen.queryByText("Password required")).not.toBeInTheDocument()
	})

	it("still displays a sealed PDF with no password and no /Encrypt using the scrollable preview", async () => {
		getNotarizedPdfDocumentPassword.mockReturnValue(null)
		fetchNotarizedPdfBlob.mockResolvedValue(
			new Blob(["%PDF-1.7\nplain sealed bytes"], { type: "application/pdf" })
		)

		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				pdfSourceUrl="https://api.test/v1/sessions/meetings/m1/documents/f1/notarized-pdf"
				displayName="Affidavit.pdf"
				description="Review the notarized document."
				kyc={null}
			/>
		)

		await waitFor(() => {
			expect(fetchNotarizedPdfBlob).toHaveBeenCalled()
			expect(screen.getByTitle("Document preview: Affidavit.pdf")).toHaveAttribute(
				"data-pdf-src",
				"blob:mock-pdf"
			)
		})
		expect(screen.queryByText("Password required")).not.toBeInTheDocument()
	})

	it("preserves paper-size reporting and extra signer details with the scrollable panel", async () => {
		inspectPdfPageSize.mockResolvedValue({
			label: "A4",
			dimensions: "8.27 x 11.69 in",
			pageCount: 2,
		})
		render(
			<DocumentPreviewWithKycDialog
				open
				onOpenChange={vi.fn()}
				fileObjectId="file_1"
				displayName="Agreement.pdf"
				description="Review the document."
				viewerHash="#view=FitH"
				sidePanelExtra={<p>Signer status: Ready</p>}
				kyc={{ name: "Jane Client", governmentIdType: null, front: null, back: null }}
			/>
		)
		expect(await screen.findByText("Paper size: A4 (8.27 x 11.69 in) · 2 pages")).toBeVisible()
		expect(screen.getByText("Signer status: Ready")).toBeVisible()
		expect(screen.getByTitle("Document preview: Agreement.pdf")).toHaveAttribute(
			"data-pdf-src",
			"blob:mock-pdf"
		)
	})
})
