import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { QuicksignNotarizedPdfActions } from "@/features/quicksign/components/quicksign-notarized-pdf-actions"

const signersQuery = vi.hoisted(() => vi.fn())

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useListMeetingDocumentSignersQuery: signersQuery,
	useMeetingSigningUpdatedSync: vi.fn(),
}))

vi.mock("@/features/appointments/lib/open-notarized-pdf", () => ({
	downloadNotarizedPdfFromApiUrl: vi.fn(),
	fetchNotarizedPdfBlob: vi.fn().mockResolvedValue(new Blob(["%PDF"], { type: "application/pdf" })),
	notifyNotarizedPdfOpenFailure: vi.fn(),
	NOTARIZED_PDF_PROCESSING_MESSAGE:
		"Please wait, your document is still processing. We will notify you once your document is ready.",
}))

vi.mock("@/features/appointments/components/meeting/document-preview-with-kyc-dialog", () => ({
	DocumentPreviewWithKycDialog: () => null,
}))

vi.mock("@/features/appointments/lib/use-notarized-pdf-view-cooldown", () => ({
	useNotarizedPdfViewCooldown: () => ({
		pending: false,
		onCooldown: false,
		runView: async (action: () => Promise<void>) => action(),
	}),
}))

function renderActions(notarizedStoredInDb: boolean) {
	signersQuery.mockReturnValue({
		isPending: false,
		dataUpdatedAt: 1,
		data: {
			completed: true,
			notarizedStoredInDb,
			documentPassword: "test-password",
		},
	})

	return render(
		<QuicksignNotarizedPdfActions
			appointmentId="apt-1"
			documentFileId="file-1"
			documentTitle="AFFIDAVIT OF LOSS - JAELA.pdf"
			registrySynced
			canAccessNotarized
		/>
	)
}

describe("QuicksignNotarizedPdfActions", () => {
	it("shows View and Download after the sealed PDF is stored", () => {
		renderActions(true)

		expect(screen.getByRole("button", { name: "View" })).toBeEnabled()
		expect(screen.getByRole("button", { name: "Download" })).toBeEnabled()
		expect(screen.getByText(/Your notarized document is ready/)).toBeInTheDocument()
	})

	it("shows View and Download while the sealed PDF is still processing", () => {
		renderActions(false)

		expect(screen.getByRole("button", { name: "View" })).toBeEnabled()
		expect(screen.getByRole("button", { name: "Download" })).toBeEnabled()
		expect(
			screen.getByText(
				"Please wait, your document is still processing. We will notify you once your document is ready."
			)
		).toBeInTheDocument()
		expect(
			screen.getByText(/You can also try View again shortly while it finishes processing/)
		).toBeInTheDocument()
	})
})
