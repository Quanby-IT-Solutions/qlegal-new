import type * as ReactQuery from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { Appointment, AppointmentAttachment, MeetingPaymentStatus } from "@repo/contracts"

import { SessionDocumentsPanel } from "./session-documents-panel"

const appointment: Appointment = {
	id: "apt-1",
	title: "Affidavit session",
	status: "in_session",
	sessionMode: "remote",
	appointmentPurpose: "notarization",
	kind: "meeting",
	clientId: "client-1",
	enpId: "enp-1",
} as Appointment

const attachment: AppointmentAttachment = {
	id: "att-1",
	fileObjectId: "file-1",
	documentName: "1AFFIDAVIT OF LOSS.pdf",
	documentType: "Affidavit of Loss",
	mimeType: "application/pdf",
	sizeBytes: 64_307,
	feePhp: 230,
	feeRemarks: null,
	linkedAt: "2026-11-02T00:00:00.000Z",
	signingMode: "live",
	doconchainProjectUuid: "proj-1",
	quicksignProjectId: null,
} as AppointmentAttachment

const paymentStatus: MeetingPaymentStatus = {
	appointmentId: "apt-1",
	required: true,
	paid: true,
	status: "succeeded",
	totalFeePhp: 230,
	breakdown: {
		notarialFeePhp: 230,
		qreditsFeePhp: 0,
		processingFeePhp: 0,
		vatPhp: 0,
		totalPhp: 230,
	},
} as MeetingPaymentStatus

vi.mock("@/env", () => ({
	env: { NEXT_PUBLIC_API_BASE_URL: "https://api.example.test" },
}))

vi.mock("@/services/ws/ws-client", () => ({
	useQlegalSocketConnected: () => true,
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: { id: "enp-1", role: "enp" } }),
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({ data: appointment }),
}))

vi.mock("../../api/meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({
		data: [attachment],
		isSuccess: true,
		dataUpdatedAt: 1,
	}),
	useAppointmentBookedDocumentTypesQuery: () => ({ data: [] }),
	useLinkMeetingDocumentMutation: (...args: unknown[]) => linkMeetingDocumentMock(...args),
	usePrincipalMeetingDocumentUploadMutation: (...args: unknown[]) => principalUploadMock(...args),
	useCreateMeetingDocumentProjectMutation: (...args: unknown[]) =>
		createMeetingDocumentProjectMock(...args),
	useUpdateMeetingDocumentFeeMutation: (...args: unknown[]) =>
		updateMeetingDocumentFeeMock(...args),
	useDeleteMeetingDocumentMutation: (...args: unknown[]) => deleteMeetingDocumentMock(...args),
	useMeetingSignerParticipantsQuery: () => ({ data: [], isSuccess: true }),
	useListMeetingDocumentSignersQuery: () => ({
		data: {
			completed: false,
			totalCount: 1,
			signedCount: 0,
			doconchainProjectUuid: "proj-1",
			doconchainDeclined: false,
			notarizedStoredInDb: false,
			documentPassword: null,
			signingMode: "live",
		},
		isPending: false,
		dataUpdatedAt: 1,
	}),
	useListMeetingDocumentSignerAssignmentsQuery: () => ({
		data: { signers: [] },
		isSuccess: true,
	}),
	useMeetingSigningUpdatedSync: () => undefined,
	useMeetingEnpKycIdQuery: () => ({ data: undefined, isLoading: false, isError: false }),
	useMeetingClientKycIdQuery: () => ({ data: undefined, isLoading: false, isError: false }),
}))

vi.mock("@tanstack/react-query", async importOriginal => {
	const actual = await importOriginal<typeof ReactQuery>()
	return {
		...actual,
		useQueryClient: () => ({ invalidateQueries: vi.fn() }),
	}
})

vi.mock("@/features/appointments/lib/use-notarized-pdf-prefetch", () => ({
	useNotarizedPdfPrefetch: () => ({ isReady: false, error: null }),
}))

vi.mock("./document/document-actions", () => ({
	DocumentActions: () => <div>Document actions</div>,
}))

vi.mock("./upload-document-modal", () => ({
	UploadDocumentModal: () => null,
}))

vi.mock("./session-charges-export-buttons", () => ({
	SessionChargesExportButtons: () => null,
}))

vi.mock("./meeting-fee-breakdown", () => ({
	MeetingFeeBreakdownView: () => null,
}))

vi.mock("./meeting-payment-status-strip", () => ({
	MeetingPaymentStatusStrip: () => null,
}))

vi.mock("@/features/quicksign/components/enp-location-anchor-card", () => ({
	EnpLocationAnchorCard: () => null,
}))

vi.mock("@/features/appointments/components/document-password-copy", () => ({
	DocumentPasswordCopy: () => null,
}))

const documentSigning = {
	handleSignClick: vi.fn(),
} as never

const documentPlotting = {} as never

const unpaidStatus: MeetingPaymentStatus = {
	...paymentStatus,
	paid: false,
	status: "pending",
} as MeetingPaymentStatus

const principalUploadMock = vi.fn((..._args: unknown[]) => ({
	mutateAsync: vi.fn(),
	isPending: false,
}))
const deleteMeetingDocumentMock = vi.fn((..._args: unknown[]) => ({
	mutateAsync: vi.fn(),
	isPending: false,
}))
const linkMeetingDocumentMock = vi.fn((..._args: unknown[]) => ({
	mutateAsync: vi.fn(),
	isPending: false,
}))
const createMeetingDocumentProjectMock = vi.fn((..._args: unknown[]) => ({
	mutateAsync: vi.fn(),
	isPending: false,
	variables: undefined,
}))
const updateMeetingDocumentFeeMock = vi.fn((..._args: unknown[]) => ({
	mutateAsync: vi.fn(),
	isPending: false,
	variables: undefined,
}))

describe("SessionDocumentsPanel document cards", () => {
	it("shows the ENP fee editor with a Save button before payment", () => {
		render(
			<SessionDocumentsPanel
				appointmentId="apt-1"
				isEnp
				isClient={false}
				paymentStatus={unpaidStatus}
				documentSigning={documentSigning}
				documentPlotting={documentPlotting}
			/>
		)

		expect(screen.getByLabelText("Notarization fee (PHP)")).toHaveValue(230)
		expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
		expect(screen.getByText(/Saved:/)).toBeInTheDocument()
	})

	it("saves edited remarks with a charged notarial fee", async () => {
		const updateFee = vi.fn().mockResolvedValue({
			...attachment,
			feeRemarks: "First line\nSecond line",
		})
		updateMeetingDocumentFeeMock.mockReturnValue({
			mutateAsync: updateFee,
			isPending: false,
			variables: undefined,
		} as never)
		const user = userEvent.setup()
		renderMeetingDocuments(unpaidStatus)
		// Free text is only offered behind "Other"; the presets are stored as-is.
		await user.click(screen.getByRole("combobox", { name: "Rate or reason" }))
		await user.click(await screen.findByRole("option", { name: "Other" }))
		fireEvent.change(screen.getByLabelText("Required remarks"), {
			target: { value: "First line\nSecond line" },
		})
		fireEvent.click(screen.getByRole("button", { name: "Save" }))
		await waitFor(() =>
			expect(updateFee).toHaveBeenCalledWith({
				fileObjectId: "file-1",
				feePhp: 230,
				feeRemarks: "First line\nSecond line",
			})
		)
	})

	function renderMeetingDocuments(status: MeetingPaymentStatus) {
		return render(
			<SessionDocumentsPanel
				appointmentId="apt-1"
				isEnp
				isClient={false}
				paymentStatus={status}
				documentSigning={documentSigning}
				documentPlotting={documentPlotting}
			/>
		)
	}

	it("does not show per-document fee text or the ENP fee editor after payment", () => {
		render(
			<SessionDocumentsPanel
				appointmentId="apt-1"
				isEnp
				isClient={false}
				paymentStatus={paymentStatus}
				documentSigning={documentSigning}
				documentPlotting={documentPlotting}
			/>
		)

		expect(screen.getByText("1AFFIDAVIT OF LOSS.pdf")).toBeVisible()
		expect(screen.queryByText(/^Fee:/)).not.toBeInTheDocument()
		expect(screen.queryByText(/Notarization fee \(PHP\)/i)).not.toBeInTheDocument()
		expect(screen.queryByLabelText(/Notarization fee/i)).not.toBeInTheDocument()
	})

	it("keeps the documents list usable and lets session charges scroll when expanded", () => {
		render(
			<SessionDocumentsPanel
				appointmentId="apt-1"
				isEnp
				isClient={false}
				paymentStatus={paymentStatus}
				documentSigning={documentSigning}
				documentPlotting={documentPlotting}
			/>
		)

		const lockedNotice = screen.getByText(/uploads are locked/i)
		expect(lockedNotice).toBeVisible()
		const list = lockedNotice.closest(".overflow-y-auto")
		expect(list).toHaveClass("min-h-[12rem]", "overflow-y-auto")

		const charges = screen.getByLabelText("Toggle session charges")
		expect(charges).toBeVisible()
		const chargesShell = charges.closest(".max-h-\\[min\\(45vh\\,20rem\\)\\]")
		expect(chargesShell).toHaveClass("max-h-[min(45vh,20rem)]", "shrink-0", "overflow-hidden")
		expect(chargesShell?.className ?? "").not.toMatch(/shadow-\[/)

		fireEvent.click(charges)
		const fees = screen.getByLabelText("Session fees total")
		expect(fees).toBeVisible()
		expect(screen.getByText("All priced")).toBeVisible()
		expect(fees.parentElement).toHaveClass("overflow-y-auto")
		expect(fees.parentElement?.className ?? "").not.toMatch(/max-h-20/)
		expect(fees.querySelector("ul")?.className ?? "").not.toMatch(/max-h-20/)
	})
})
