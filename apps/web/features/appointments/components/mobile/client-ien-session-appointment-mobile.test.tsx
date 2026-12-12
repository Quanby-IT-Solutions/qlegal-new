import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import {
	CLIENT_IEN_COMPLETED_INSTRUCTION,
	ClientIenSessionAppointmentMobile,
} from "./client-ien-session-appointment-mobile"

const env = vi.hoisted(() => ({
	attachments: [] as Array<Record<string, unknown>>,
	notarized: false,
}))

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({ data: env.attachments }),
	useMeetingPaymentStatusQuery: () => ({ data: undefined, isSuccess: true, isError: false }),
}))

vi.mock("../appointment-ien-document-preview-card", () => ({
	useAppointmentIenDocumentState: () => ({
		signersQ: { isPending: false },
		signersResult: { completed: env.notarized },
		signingComplete: env.notarized,
		notarizedPdfLocked: false,
		notarizedPdfLoading: false,
		notarizedPdfError: false,
		notarizedPdfUrl: env.notarized ? "/api/notarized.pdf" : null,
		notarizedPdfName: "Affidavit-notarized.pdf",
		showNotarizedDocument: env.notarized,
		documentName: "Affidavit.pdf",
		password: env.notarized ? "QX7-4492" : null,
		statusNote: null,
	}),
}))

vi.mock("../appointment-payment-receipt-disclosure", () => ({
	AppointmentPaymentReceiptDisclosure: ({ variant }: { variant?: string }) => (
		<div data-testid="receipt" data-variant={variant ?? "default"} />
	),
}))

vi.mock("@/features/document-review/components/mobile/mobile-fullscreen-document-viewer", () => ({
	MobileFullscreenDocumentViewer: ({
		open,
		fileObjectId,
	}: {
		open: boolean
		fileObjectId: string
	}) =>
		open ? <div data-testid="mobile-fullscreen-document-viewer" data-file={fileObjectId} /> : null,
}))

vi.mock("@/features/appointments/components/meeting/document-preview-with-kyc-dialog", () => ({
	DocumentPreviewWithKycDialog: ({ open }: { open: boolean }) =>
		open ? <div data-testid="notarized-preview" /> : null,
}))

vi.mock("@/features/messages/components/dm-peer-unread-badge", () => ({
	DmPeerUnreadBadge: () => null,
}))

const baseAppointment = {
	id: "apt-1",
	title: "Affidavit of Loss",
	status: "in_session",
	sessionMode: "in_person",
	kind: "quicksign",
	appointmentPurpose: "notarization",
	notarizationType: "acknowledgment",
	scheduledAt: "2026-12-07T02:00:00.000Z",
	enpId: "enp-1",
	enpName: "Notary Testing",
	clientName: "clients Testing",
	clientPhone: "+63 917 000 0000",
	quoteExternalPaidFeePhp: null,
} as unknown as Appointment

const waitingStep = {
	action: null,
	instruction: "The notary is preparing your document.",
	waitingOnOthers: true,
}

function renderPage(
	extra: Partial<React.ComponentProps<typeof ClientIenSessionAppointmentMobile>> = {}
) {
	const onReschedule = vi.fn()
	const onOpenChat = vi.fn()
	render(
		<ClientIenSessionAppointmentMobile
			appointment={baseAppointment}
			displayTitle="Affidavit of Loss"
			statusLabel="In Session"
			completed={false}
			nextStep={waitingStep}
			canReschedule
			onReschedule={onReschedule}
			join={null}
			confirmNotarialBookHref={null}
			showChat
			onOpenChat={onOpenChat}
			{...extra}
		/>
	)
	return { onReschedule, onOpenChat }
}

beforeEach(() => {
	env.attachments = [{ fileObjectId: "file-1", fileName: "Affidavit.pdf" }]
	env.notarized = false
})

afterEach(cleanup)

describe("ClientIenSessionAppointmentMobile — in session", () => {
	it("schedule card, one Waiting message and a full-width Reschedule", async () => {
		const user = userEvent.setup()
		const { onReschedule } = renderPage()

		expect(screen.getByTestId("client-ien-status-chip")).toHaveTextContent("In Session")
		const summary = screen.getByRole("region", { name: "Appointment summary" })
		expect(summary).toHaveTextContent("IEN · Acknowledgment")
		const parties = within(summary).getAllByTestId("client-ien-party-row")
		expect(parties[0]).toHaveTextContent("Notary Testing")
		expect(parties[0]).toHaveTextContent("Notary")
		expect(parties[1]).toHaveTextContent("clients Testing")
		expect(parties[1]).toHaveTextContent("+63 917 000 0000")

		const next = screen.getByTestId("client-ien-next-step")
		expect(next).toHaveTextContent("Waiting")
		expect(next).toHaveTextContent("The notary is preparing your document.")
		expect(screen.queryByText("Session in progress")).not.toBeInTheDocument()

		await user.click(screen.getByTestId("client-ien-reschedule"))
		expect(onReschedule).toHaveBeenCalledTimes(1)
		expect(screen.queryByTestId("receipt")).not.toBeInTheDocument()
	})

	it("the document sheet has no footer while it peeks; View document appears once open", async () => {
		const user = userEvent.setup()
		renderPage()

		const sheet = screen.getByTestId("client-ien-documents-sheet")
		expect(sheet).toHaveTextContent("1 document · Affidavit.pdf")
		expect(within(sheet).queryByTestId("ien-peek-sheet-footer")).not.toBeInTheDocument()
		expect(screen.getByTestId("client-qchat-fab")).toBeInTheDocument()

		await user.click(within(sheet).getByTestId("ien-peek-sheet-header"))
		expect(screen.queryByTestId("client-qchat-fab")).not.toBeInTheDocument()
		const footer = within(sheet).getByTestId("ien-peek-sheet-footer")
		await user.click(within(footer).getByRole("button", { name: "View document" }))
		expect(screen.getByTestId("mobile-fullscreen-document-viewer")).toHaveAttribute(
			"data-file",
			"file-1"
		)
	})

	it("keeps the Join session link for the booking client", () => {
		renderPage({
			join: {
				href: "/appointments/apt-1/ien-sign?role=principal",
				label: "Join session",
				locked: false,
			},
		})
		expect(screen.getByRole("link", { name: "Join session" })).toHaveAttribute(
			"href",
			"/appointments/apt-1/ien-sign?role=principal"
		)
	})

	it("locks Join until the client verifies identity", () => {
		renderPage({ join: { href: "/x", label: "Join session", locked: true } })
		expect(screen.queryByRole("link", { name: "Join session" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Join session" })).toBeDisabled()
		expect(screen.getByText("Verify identity on Profile to join")).toBeVisible()
	})

	it("opens QChat from the FAB", async () => {
		const user = userEvent.setup()
		const { onOpenChat } = renderPage()
		await user.click(screen.getByRole("button", { name: "Open QChat" }))
		expect(onOpenChat).toHaveBeenCalledTimes(1)
	})
})

describe("ClientIenSessionAppointmentMobile — notarized", () => {
	it("Notarized sheet with Download + View; password inside; receipt is one flat row", async () => {
		env.notarized = true
		const user = userEvent.setup()
		renderPage({
			appointment: { ...baseAppointment, status: "ended" } as Appointment,
			statusLabel: "Completed",
			completed: true,
			canReschedule: false,
			nextStep: { action: null, instruction: "Old copy below.", waitingOnOthers: true },
		})

		expect(screen.getByTestId("client-ien-status-chip")).toHaveTextContent("Completed")
		const next = screen.getByTestId("client-ien-next-step")
		expect(next).toHaveTextContent("Next step")
		expect(next).toHaveTextContent(CLIENT_IEN_COMPLETED_INSTRUCTION)
		expect(screen.queryByTestId("client-ien-reschedule")).not.toBeInTheDocument()
		expect(screen.getByTestId("receipt")).toHaveAttribute("data-variant", "row")

		const sheet = screen.getByTestId("client-ien-documents-sheet")
		expect(sheet).toHaveTextContent("Notarized document")
		const footer = within(sheet).getByTestId("ien-peek-sheet-footer")
		expect(within(footer).getByRole("button", { name: "Download" })).toBeEnabled()
		await user.click(within(footer).getByRole("button", { name: "View" }))
		expect(screen.getByTestId("notarized-preview")).toBeInTheDocument()

		await user.click(within(sheet).getByTestId("ien-peek-sheet-header"))
		expect(within(sheet).getByTestId("document-password-row")).toHaveTextContent("QX7-4492")
	})
})
