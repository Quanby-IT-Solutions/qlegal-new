import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { BookingQuotePaymentContent } from "./booking-quote-payment-content"

const selectMutate = vi.fn()
const acceptMutate = vi.fn()
const paymentChannelsMock = vi.hoisted(() => ({
	channels: ["external", "cash"] as Array<"external" | "cash" | "altpaynet">,
	externalPayment: null as null | { proofStatus: string },
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAcceptBookingQuoteMutation: () => ({ mutate: acceptMutate, isPending: false }),
	useSelectBookingQuotePaymentChannelMutation: () => ({
		mutate: selectMutate,
		isPending: false,
	}),
	useAppointmentQuery: () => ({
		data: undefined,
		refetch: vi.fn(),
	}),
	useBookingQuotePaymentStatusQuery: () => ({
		data: {
			availablePaymentChannels: paymentChannelsMock.channels,
			paid: false,
			externalPayment: paymentChannelsMock.externalPayment,
		},
		isLoading: false,
		refetch: vi.fn(),
	}),
}))

vi.mock("./booking-quote-payment-panel", () => ({
	BookingQuotePaymentPanel: ({ submitContainer }: { submitContainer?: HTMLElement | null }) => (
		<div
			data-testid="payment-panel"
			data-submit-slot={submitContainer === undefined ? "inline" : "footer"}
		>
			Payment panel
		</div>
	),
}))

const baseAppointment = {
	id: "apt-1",
	status: "quote_sent",
	sessionMode: "remote",
	appointmentPurpose: "notarization",
	quotePaymentChannel: null,
	quoteTotalPhp: 230,
	clientId: "client-1",
	enpId: "enp-1",
} as unknown as Appointment

describe("BookingQuotePaymentContent client channel choice", () => {
	beforeEach(() => {
		selectMutate.mockReset()
		acceptMutate.mockReset()
		paymentChannelsMock.channels = ["external", "cash"]
		paymentChannelsMock.externalPayment = null
	})

	it("shows ENP payment options and lets the client continue with a choice", async () => {
		const user = userEvent.setup()
		render(
			<BookingQuotePaymentContent appointment={baseAppointment} enabled idPrefix="qa" />
		)

		expect(screen.getByText("How will you pay?")).toBeVisible()
		expect(screen.getByText(/External \(GCash, Maya, bank transfer\)/)).toBeVisible()
		expect(screen.getByText(/^Cash$/)).toBeVisible()
		expect(screen.queryByTestId("payment-panel")).not.toBeInTheDocument()

		await user.click(screen.getByLabelText(/^Cash/))
		await user.click(screen.getByRole("button", { name: "Continue" }))

		expect(selectMutate).toHaveBeenCalledWith(
			{ id: "apt-1", paymentChannel: "cash" },
			expect.any(Object)
		)
	})

	it("never offers cash when cash is disabled (RON-141 CTC)", () => {
		render(
			<BookingQuotePaymentContent
				appointment={{ ...baseAppointment, sessionMode: "in_person" }}
				enabled
				allowCash={false}
				idPrefix="qa-ctc"
			/>
		)

		expect(screen.getByText(/External \(GCash, Maya, bank transfer\)/)).toBeVisible()
		expect(screen.queryByText(/^Cash$/)).not.toBeInTheDocument()
	})

	it("hides the in-person cash option on a locked channel when cash is disabled", () => {
		render(
			<BookingQuotePaymentContent
				appointment={{
					...baseAppointment,
					sessionMode: "in_person",
					quotePaymentChannel: "external",
				}}
				enabled
				allowCash={false}
				idPrefix="qa-ctc-locked"
			/>
		)

		expect(screen.queryByText(/Pay cash in person/)).not.toBeInTheDocument()
		expect(screen.getByTestId("payment-panel")).toBeVisible()
	})

	it("RON-188: hides cash when the API omits it for a CTC quote shell", () => {
		paymentChannelsMock.channels = ["external"]
		render(
			<BookingQuotePaymentContent
				appointment={{
					...baseAppointment,
					sessionMode: "in_person",
					quotePaymentChannel: "external",
				}}
				enabled
				idPrefix="qa-ctc-api"
			/>
		)

		expect(screen.queryByText(/Pay cash in person/)).toBeNull()
		expect(screen.getByTestId("payment-panel")).toBeVisible()
	})

	it("skips the picker when the channel is already locked", () => {
		render(
			<BookingQuotePaymentContent
				appointment={{ ...baseAppointment, quotePaymentChannel: "external" }}
				enabled
				idPrefix="qa-locked"
			/>
		)

		expect(screen.queryByText("How will you pay?")).not.toBeInTheDocument()
		expect(screen.getByTestId("payment-panel")).toBeVisible()
	})
	it("sheet variant renders Continue into the footer slot and outlines the selected option", async () => {
		const user = userEvent.setup()
		const slot = document.createElement("div")
		slot.setAttribute("data-testid", "footer-slot")
		document.body.appendChild(slot)
		render(
			<BookingQuotePaymentContent
				appointment={baseAppointment}
				enabled
				idPrefix="qa-sheet"
				variant="sheet"
				actionsContainer={slot}
			/>
		)

		const external = screen.getByLabelText(/^External/).closest("[data-selected]")
		expect(external).toHaveClass("border-primary")
		const continueButton = within(slot).getByRole("button", { name: "Continue" })
		expect(screen.getAllByRole("button", { name: "Continue" })).toHaveLength(1)

		await user.click(continueButton)
		expect(selectMutate).toHaveBeenCalledWith(
			{ id: "apt-1", paymentChannel: "external" },
			expect.any(Object)
		)

		await user.click(screen.getByLabelText(/^Cash/))
		await user.click(within(slot).getByRole("button", { name: "Continue" }))
		expect(selectMutate).toHaveBeenLastCalledWith(
			{ id: "apt-1", paymentChannel: "cash" },
			expect.any(Object)
		)
		slot.remove()
	})

	it("sheet variant renders the cash confirm into the footer slot on a locked cash quote", async () => {
		const user = userEvent.setup()
		const onAcceptCash = vi.fn()
		const slot = document.createElement("div")
		document.body.appendChild(slot)
		render(
			<BookingQuotePaymentContent
				appointment={{ ...baseAppointment, quotePaymentChannel: "cash" }}
				enabled
				idPrefix="qa-sheet-cash"
				variant="sheet"
				actionsContainer={slot}
				onAcceptCash={onAcceptCash}
			/>
		)

		await user.click(within(slot).getByRole("button", { name: "Confirm (pay cash)" }))
		expect(onAcceptCash).toHaveBeenCalledTimes(1)
		slot.remove()
	})
	it("sheet: hands the footer slot to the external proof panel instead of the hint", () => {
		paymentChannelsMock.externalPayment = { proofStatus: "awaiting_proof" }
		const slot = document.createElement("div")
		document.body.appendChild(slot)
		render(
			<BookingQuotePaymentContent
				appointment={{ ...baseAppointment, quotePaymentChannel: "external" }}
				enabled
				idPrefix="qa-sheet-external"
				variant="sheet"
				actionsContainer={slot}
			/>
		)

		expect(screen.getByTestId("payment-panel")).toHaveAttribute("data-submit-slot", "footer")
		expect(screen.queryByText(/Upload your proof of payment so your notary can confirm/)).toBeNull()
		expect(slot).toBeEmptyDOMElement()
		slot.remove()
	})

	it("desktop: keeps the inline external hint and inline submit", () => {
		paymentChannelsMock.externalPayment = { proofStatus: "awaiting_proof" }
		render(
			<BookingQuotePaymentContent
				appointment={{ ...baseAppointment, quotePaymentChannel: "external" }}
				enabled
				idPrefix="qa-desktop-external"
			/>
		)

		expect(screen.getByTestId("payment-panel")).toHaveAttribute("data-submit-slot", "inline")
		expect(
			screen.getByText("Upload your proof of payment so your notary can confirm")
		).toBeVisible()
	})

	it("sheet: after proof is submitted, does not show the upload-proof hint and still gives the footer slot to the panel", () => {
		paymentChannelsMock.externalPayment = { proofStatus: "submitted" }
		const slot = document.createElement("div")
		document.body.appendChild(slot)
		render(
			<BookingQuotePaymentContent
				appointment={{ ...baseAppointment, quotePaymentChannel: "external" }}
				enabled
				idPrefix="qa-sheet-submitted"
				variant="sheet"
				actionsContainer={slot}
			/>
		)

		expect(screen.getByTestId("payment-panel")).toHaveAttribute("data-submit-slot", "footer")
		expect(screen.queryByText(/Upload your proof of payment so your notary can confirm/)).toBeNull()
		expect(slot).toBeEmptyDOMElement()
		slot.remove()
	})

	it("desktop: submitted proof does not add a footer waiting box; the inline hint is not the post-submit copy", () => {
		paymentChannelsMock.externalPayment = { proofStatus: "submitted" }
		render(
			<BookingQuotePaymentContent
				appointment={{ ...baseAppointment, quotePaymentChannel: "external" }}
				enabled
				idPrefix="qa-desktop-submitted"
			/>
		)

		expect(screen.getByTestId("payment-panel")).toHaveAttribute("data-submit-slot", "inline")
		expect(
			screen.getByText("Upload your proof of payment so your notary can confirm")
		).toBeVisible()
		expect(screen.queryByText("Waiting for your notary to approve your payment")).toBeNull()
		expect(screen.queryByText("Awaiting approval")).toBeNull()
	})
})
