import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import { TransactionsList } from "./transactions-list"

const push = vi.hoisted(() => vi.fn())

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push, replace: vi.fn() }),
}))

vi.mock("@/features/appointments/components/appointment-payment-receipt-disclosure", () => ({
	AppointmentPaymentReceiptDisclosure: () => null,
}))

const VIEWER = "enp_viewer"

function appointment(
	overrides: Partial<Appointment> & Pick<Appointment, "id" | "status">
): Appointment {
	return {
		title: "AFFIDAVIT OF LOSS - JAELA",
		enpId: VIEWER,
		enpName: "Christian ENP",
		clientId: "client_1",
		clientName: "chanosfdsa montesor",
		scheduledAt: "2026-12-13T06:55:00.000Z",
		appointmentPurpose: "notarization",
		sessionMode: "remote",
		rescheduledAt: null,
		canStart: true,
		...overrides,
	} as Appointment
}

function upload(
	overrides: Partial<DocumentReviewRequest> & Pick<DocumentReviewRequest, "id" | "status">
): DocumentReviewRequest {
	return {
		title: "Special Power of Attorney",
		clientId: VIEWER,
		enpId: "enp_other",
		enpName: "Atty. Other Notary",
		sessionMode: "remote",
		appointmentPurpose: "notarization",
		notarizationType: "acknowledgment",
		quoteTotalPhp: null,
		quoteFeePhp: null,
		quoteScheduledAt: null,
		quoteNotes: null,
		note: null,
		approvedAppointmentId: null,
		quoteAppointmentId: null,
		childAppointmentIds: [],
		proposedSlots: [],
		createdAt: new Date("2026-12-14T03:00:00.000Z"),
		...overrides,
	} as DocumentReviewRequest
}

function renderList(props: {
	appointments?: Appointment[]
	selfUploads?: DocumentReviewRequest[]
}) {
	return render(
		<TransactionsList
			appointments={props.appointments ?? []}
			selfUploads={props.selfUploads}
			loading={false}
			viewerId={VIEWER}
			onViewDetails={vi.fn()}
		/>
	)
}

describe("ENP Transactions list: documents the ENP uploaded for themselves", () => {
	beforeEach(() => {
		push.mockClear()
	})

	it("shows a newly uploaded self-upload with For Review and the assigned notary", () => {
		renderList({
			appointments: [appointment({ id: "appt_paid", status: "confirmed" })],
			selfUploads: [upload({ id: "review_new", status: "pending" })],
		})

		const rows = screen.getAllByText("Special Power of Attorney")
		expect(rows.length).toBeGreaterThan(0)
		expect(screen.getAllByText("For Review").length).toBeGreaterThan(0)
		expect(screen.getAllByText("Atty. Other Notary").length).toBeGreaterThan(0)
		expect(screen.getAllByText(/Your upload/).length).toBeGreaterThan(0)
		// Count includes the appointment and the self-upload.
		expect(screen.getByText("2 transactions")).toBeInTheDocument()
	})

	it("shows Awaiting notary uploads as For Review and quoted uploads as Quote sent", () => {
		renderList({
			selfUploads: [
				upload({ id: "review_open", status: "open", title: "Open pool upload", enpId: null, enpName: null }),
				upload({ id: "review_quoted", status: "quote_sent", title: "Quoted upload" }),
			],
		})

		expect(screen.getAllByText("Open pool upload").length).toBeGreaterThan(0)
		expect(screen.getAllByText("Waiting for a notary").length).toBeGreaterThan(0)
		expect(screen.getAllByText("For Review").length).toBeGreaterThan(0)
		expect(screen.getAllByText("Quoted upload").length).toBeGreaterThan(0)
		expect(screen.getAllByText("Quote sent").length).toBeGreaterThan(0)
	})

	it("does not repeat a self-upload once its booking is shown as an appointment", () => {
		renderList({
			appointments: [
				appointment({
					id: "appt_from_upload",
					status: "confirmed",
					title: "Paid self upload",
					enpId: "enp_other",
					enpName: "Atty. Other Notary",
					clientId: VIEWER,
				}),
			],
			selfUploads: [
				upload({
					id: "review_paid",
					status: "approved",
					title: "Paid self upload",
					quoteAppointmentId: "appt_from_upload",
				}),
			],
		})

		// Desktop table + mobile cards render the same row twice at most, never an upload copy.
		expect(document.querySelectorAll("[data-self-upload='review_paid']")).toHaveLength(0)
		expect(screen.getByText("1 transaction")).toBeInTheDocument()
	})

	it("keeps the self-upload while its quote booking is not yet a shown transaction", () => {
		renderList({
			appointments: [
				appointment({ id: "appt_quote", status: "quote_sent", title: "Quoted self upload" }),
			],
			selfUploads: [
				upload({
					id: "review_quoted",
					status: "quote_sent",
					title: "Quoted self upload",
					quoteAppointmentId: "appt_quote",
				}),
			],
		})

		expect(document.querySelectorAll("[data-self-upload='review_quoted']").length).toBeGreaterThan(0)
		expect(screen.getAllByText("Quote sent").length).toBeGreaterThan(0)
	})

	it("filters self-uploads by the search box", async () => {
		const user = userEvent.setup()
		renderList({
			appointments: [appointment({ id: "appt_paid", status: "confirmed" })],
			selfUploads: [upload({ id: "review_new", status: "pending" })],
		})

		await user.type(screen.getByRole("searchbox"), "special power")
		expect(await screen.findByText("1 transaction")).toBeInTheDocument()
		expect(screen.getAllByText("Special Power of Attorney").length).toBeGreaterThan(0)
		expect(screen.queryByText("AFFIDAVIT OF LOSS - JAELA")).not.toBeInTheDocument()

		await user.clear(screen.getByRole("searchbox"))
		await user.type(screen.getByRole("searchbox"), "other notary")
		expect(await screen.findByText("1 transaction")).toBeInTheDocument()
	})

	it("opens the upload review page from the title and from View details", async () => {
		const user = userEvent.setup()
		renderList({ selfUploads: [upload({ id: "review_new", status: "pending" })] })

		const table = screen.getByRole("table")
		await user.click(within(table).getByRole("button", { name: "Special Power of Attorney" }))
		expect(push).toHaveBeenLastCalledWith("/upload-document/review_new?from=transactions")

		await user.click(within(table).getByRole("button", { name: "Actions for Special Power of Attorney" }))
		await user.click(await screen.findByRole("menuitem", { name: "View details" }))
		expect(push).toHaveBeenLastCalledWith("/upload-document/review_new?from=transactions")
	})

	it("sorts self-uploads chronologically with appointments", () => {
		renderList({
			appointments: [
				appointment({ id: "appt_old", status: "confirmed", title: "Older booking", scheduledAt: "2026-12-10T02:00:00.000Z" }),
				appointment({ id: "appt_new", status: "confirmed", title: "Newer booking", scheduledAt: "2026-12-18T02:00:00.000Z" }),
			],
			selfUploads: [
				upload({ id: "review_mid", status: "pending", title: "Middle upload", createdAt: new Date("2026-12-14T03:00:00.000Z") }),
			],
		})

		const table = screen.getByRole("table")
		const titles = within(table)
			.getAllByRole("row")
			.slice(1)
			.map(row => within(row).getAllByRole("button")[0]?.textContent)
		expect(titles).toEqual(["Newer booking", "Middle upload", "Older booking"])
	})
})
