import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	formatStaffOfwRegistrationNotes,
	type Appointment,
	type AppointmentAttachment,
} from "@repo/contracts"

import { NOTARIZED_DOCUMENT_UNAVAILABLE_COPY } from "../lib/notarized-document-link"
import { TransactionDetailsSheet } from "./transaction-details-sheet"

const queries = vi.hoisted(() => ({
	signedEnabled: false,
	sessionEntry: null as { href: string; kind: "sign" | "join" | "waiting" } | null,
	signed: {
		isSuccess: false,
		data: undefined as Array<{ appointmentId: string }> | undefined,
	},
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({ data: undefined, isLoading: false }),
}))

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({
		data: [
			{
				id: "att-1",
				fileObjectId: "obj-1",
				mimeType: "application/pdf",
				linkedAt: "2026-11-10T00:44:00.000Z",
				documentName: "AFFIDAVIT OF LOSS - JAELA.pdf",
				documentType: "Lease Agreements",
				sizeBytes: 64_307,
			},
			{
				id: "att-2",
				fileObjectId: "obj-2",
				mimeType: "application/pdf",
				linkedAt: "2026-11-10T00:44:00.000Z",
				documentName: "SPECIAL POWER OF ATTORNEY.pdf",
				documentType: "Special Power of Attorney",
				sizeBytes: 12_000,
			},
		] satisfies AppointmentAttachment[],
		isLoading: false,
		isError: false,
	}),
}))

vi.mock("@/features/signed/api/signed.hooks", () => ({
	useSignedDocumentsQuery: (enabled: boolean) => {
		queries.signedEnabled = enabled
		return {
			isSuccess: enabled && queries.signed.isSuccess,
			data: enabled ? queries.signed.data : undefined,
			isError: false,
			isLoading: enabled && !queries.signed.isSuccess,
		}
	},
}))

vi.mock("@/features/appointments/lib/use-booking-client-session-entry", () => ({
	useBookingClientSessionEntry: () => queries.sessionEntry,
}))

vi.mock("@/features/appointments/components/appointment-payment-receipt-disclosure", () => ({
	AppointmentPaymentReceiptDisclosure: () => null,
}))

function appointment(overrides: Partial<Appointment> = {}): Appointment {
	return {
		id: "apt-1",
		title: "AFFIDAVIT OF LOSS - JAELA",
		status: "ended",
		sessionMode: "remote",
		appointmentPurpose: "notarization",
		notarizationType: "acknowledgment",
		enbSigningStatus: "completed",
		enpName: "Christian ENP",
		clientName: "Jaela",
		scheduledAt: "2026-11-10T00:43:00.000Z",
		durationMinutes: 30,
		description: null,
		location: null,
		bookingPaymentMethod: "cash",
		quoteTotalPhp: 130,
		viewerIsGuestInvitee: false,
		...overrides,
	} as Appointment
}

function renderSheet(
	overrides: Partial<Appointment> = {},
	options: {
		viewerIsClient?: boolean
		notarizationComplete?: boolean | null
		sessionEntry?: { href: string; kind: "sign" | "join" | "waiting" } | null
	} = {}
) {
	queries.signedEnabled = false
	queries.sessionEntry = options.sessionEntry ?? null
	return render(
		<TransactionDetailsSheet
			appointment={appointment(overrides)}
			onOpenChange={vi.fn()}
			viewerIsClient={options.viewerIsClient ?? true}
			notarizationComplete={options.notarizationComplete ?? null}
		/>
	)
}

describe("TransactionDetailsSheet documents", () => {
	beforeEach(() => {
		queries.signed.isSuccess = true
		queries.signed.data = [{ appointmentId: "apt-1" }, { appointmentId: "apt-1" }]
	})

	it("replaces the original rows with one notarized link on a completed client notarization", () => {
		renderSheet()

		expect(queries.signedEnabled).toBe(true)
		expect(screen.getByRole("link", { name: "View notarized document" })).toHaveAttribute(
			"href",
			"/notarized?appointmentId=apt-1"
		)
		expect(screen.getAllByRole("link", { name: "View notarized document" })).toHaveLength(1)
		expect(screen.queryByText("AFFIDAVIT OF LOSS - JAELA.pdf")).not.toBeInTheDocument()
		expect(screen.queryByText("SPECIAL POWER OF ATTORNEY.pdf")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "View" })).not.toBeInTheDocument()
	})

	it("shows the neutral unavailable row when no signed document exists yet", () => {
		queries.signed.isSuccess = true
		queries.signed.data = []
		renderSheet()

		expect(screen.getByText(NOTARIZED_DOCUMENT_UNAVAILABLE_COPY)).toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "View notarized document" })).not.toBeInTheDocument()
		expect(screen.queryByText("AFFIDAVIT OF LOSS - JAELA.pdf")).not.toBeInTheDocument()
		expect(screen.queryByText(/document is ready/i)).not.toBeInTheDocument()
	})

	it("shows the same neutral row while signed-document readiness is unknown", () => {
		queries.signed.isSuccess = false
		queries.signed.data = undefined
		renderSheet()

		expect(screen.getByText(NOTARIZED_DOCUMENT_UNAVAILABLE_COPY)).toBeInTheDocument()
		expect(screen.queryByRole("link")).not.toBeInTheDocument()
	})

	it("keeps the original documents for a booking that is not a completed notarization", () => {
		renderSheet({ status: "confirmed", enbSigningStatus: "not_started" })

		expect(queries.signedEnabled).toBe(false)
		expect(screen.getByText("AFFIDAVIT OF LOSS - JAELA.pdf")).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "View" })).toHaveLength(2)
		expect(screen.queryByRole("link", { name: "View notarized document" })).not.toBeInTheDocument()
	})

	it("keeps the original documents for an ended session that is not finished notarization", () => {
		renderSheet({ enbSigningStatus: "not_started" }, { notarizationComplete: false })

		expect(queries.signedEnabled).toBe(false)
		expect(screen.getByText("AFFIDAVIT OF LOSS - JAELA.pdf")).toBeInTheDocument()
	})

	it("keeps the original documents for a completed consultation", () => {
		renderSheet({ appointmentPurpose: "consultation" })

		expect(queries.signedEnabled).toBe(false)
		expect(screen.getByText("AFFIDAVIT OF LOSS - JAELA.pdf")).toBeInTheDocument()
	})

	it("keeps the original documents for a guest invitee and for an ENP viewer", () => {
		const { unmount } = renderSheet({ viewerIsGuestInvitee: true }, { viewerIsClient: false })
		expect(queries.signedEnabled).toBe(false)
		expect(screen.getByText("AFFIDAVIT OF LOSS - JAELA.pdf")).toBeInTheDocument()
		unmount()

		renderSheet({}, { viewerIsClient: false })
		expect(queries.signedEnabled).toBe(false)
		expect(screen.getAllByText("AFFIDAVIT OF LOSS - JAELA.pdf").length).toBeGreaterThan(0)
	})

	it("shows OFW registration intake fields for a waived consultation", () => {
		const notes = formatStaffOfwRegistrationNotes({
			countryOfResidence: "United Arab Emirates",
			areasOfPractice: ["Labor & Employment Law"],
			legalConcern: "Unpaid final salary",
			phone1CountryCode: "+971",
			phone1: "501234567",
			phone1Messaging: "whatsapp",
			jobTitle: "Nurse",
			company: "Clinic LLC",
		})
		renderSheet(
			{
				title: "OFW / International consultation",
				appointmentPurpose: "consultation",
				status: "confirmed",
				description: "Unpaid final salary and end-of-service benefits.",
				notes,
				quotePaymentChannel: "waived",
				bookingPaymentMethod: "waived",
			},
			{ viewerIsClient: false }
		)

		expect(screen.getByRole("heading", { name: "Registration details" })).toBeInTheDocument()
		expect(screen.getByText("Tell Us About Your Legal Concern")).toBeInTheDocument()
		expect(
			screen.getByText("Unpaid final salary and end-of-service benefits.")
		).toBeInTheDocument()
		expect(screen.getByText("Phone 1")).toBeInTheDocument()
		expect(screen.getByText("+971 501234567 (WhatsApp)")).toBeInTheDocument()
		expect(screen.getByText("Job title")).toBeInTheDocument()
		expect(screen.getByText("Nurse")).toBeInTheDocument()
	})
})

describe("TransactionDetailsSheet join action", () => {
	it("offers Join session to the booking client when their session entry is open", () => {
		renderSheet(
			{ status: "in_session", sessionMode: "in_person" },
			{ sessionEntry: { href: "/appointments/apt-1/ien-sign?role=principal", kind: "sign" } }
		)

		expect(screen.getByRole("link", { name: "Join session" })).toHaveAttribute(
			"href",
			"/appointments/apt-1/ien-sign?role=principal"
		)
	})

	it("shows no Join session without an open session entry", () => {
		renderSheet({ status: "in_session", sessionMode: "in_person" })

		expect(screen.queryByRole("link", { name: "Join session" })).not.toBeInTheDocument()
	})
})
