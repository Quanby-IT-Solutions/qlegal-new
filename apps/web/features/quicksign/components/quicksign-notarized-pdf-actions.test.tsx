import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { QuicksignNotarizedPdfActions } from "@/features/quicksign/components/quicksign-notarized-pdf-actions"

const signersQuery = vi.hoisted(() => vi.fn())

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useListMeetingDocumentSignersQuery: signersQuery,
	useMeetingSigningUpdatedSync: vi.fn(),
}))

vi.mock("@/features/appointments/lib/use-notarized-pdf-prefetch", () => ({
	useNotarizedPdfPrefetch: vi.fn(() => ({ isReady: true, error: null })),
}))

vi.mock("@/features/appointments/lib/open-notarized-pdf", () => ({
	downloadNotarizedPdfFromApiUrl: vi.fn(),
	notarizedPdfOpenErrorMessage: vi.fn(),
	viewNotarizedPdfFromApiUrl: vi.fn(),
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
		expect(screen.getByText(/Sealed notarized PDF is ready/)).toBeInTheDocument()
	})

	it("disables View and Download while the completed webhook is still saving the file", () => {
		renderActions(false)

		const waitingButtons = screen.getAllByRole("button", { name: /Waiting for seal…/ })
		expect(waitingButtons).toHaveLength(2)
		for (const button of waitingButtons) {
			expect(button).toBeDisabled()
		}
		expect(screen.getByText(/Waiting for the sealed PDF/)).toBeInTheDocument()
		expect(
			screen.getByText(/The sealed PDF is saved once from the completed webhook/)
		).toBeInTheDocument()
	})
})
