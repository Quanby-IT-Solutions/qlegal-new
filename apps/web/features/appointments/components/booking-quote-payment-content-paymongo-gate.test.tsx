
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { BookingQuotePaymentContent } from "./booking-quote-payment-content"

const selectMutate = vi.fn()
const paymentChannelsMock = vi.hoisted(() => ({
	channels: ["paymongo", "external", "cash"] as Array<"paymongo" | "external" | "cash">,
	enpPaymongoEnabled: undefined as boolean | undefined,
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAcceptBookingQuoteMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useSelectBookingQuotePaymentChannelMutation: () => ({
		mutate: selectMutate,
		isPending: false,
	}),
	useAppointmentQuery: () => ({ data: undefined, refetch: vi.fn() }),
	useBookingQuotePaymentStatusQuery: () => ({
		data: {
			availablePaymentChannels: paymentChannelsMock.channels,
			enpPaymongoEnabled: paymentChannelsMock.enpPaymongoEnabled,
			paid: false,
			externalPayment: null,
		},
		isLoading: false,
		refetch: vi.fn(),
	}),
}))

vi.mock("./booking-quote-payment-panel", () => ({
	BookingQuotePaymentPanel: () => <div data-testid="payment-panel">Payment panel</div>,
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

describe("BookingQuotePaymentContent PayMongo link gating", () => {
	beforeEach(() => {
		selectMutate.mockReset()
		paymentChannelsMock.channels = ["paymongo", "external", "cash"]
		paymentChannelsMock.enpPaymongoEnabled = undefined
	})

	it("disables PayMongo and defaults to the next option when the ENP has no active link", async () => {
		paymentChannelsMock.enpPaymongoEnabled = false
		const user = userEvent.setup()
		render(<BookingQuotePaymentContent appointment={baseAppointment} enabled idPrefix="gate" />)

		const paymongo = radioFor("paymongo")
		expect(paymongo).toHaveAttribute("aria-disabled", "true")
		expect(paymongo).not.toBeChecked()
		expect(screen.getByText("This notary hasn't set up PayMongo yet.")).toBeVisible()

		await user.click(paymongo)
		expect(paymongo).not.toBeChecked()

		const external = radioFor("external")
		expect(external).toBeChecked()

		await user.click(screen.getByRole("button", { name: "Continue" }))
		expect(selectMutate).toHaveBeenCalledWith(
			{ id: "apt-1", paymentChannel: "external" },
			expect.any(Object)
		)
	})

	it("disables Continue when PayMongo is the only option and the ENP is not linked", () => {
		paymentChannelsMock.channels = ["paymongo"]
		paymentChannelsMock.enpPaymongoEnabled = false
		render(<BookingQuotePaymentContent appointment={baseAppointment} enabled idPrefix="gate-only" />)

		expect(radioFor("paymongo")).toHaveAttribute("aria-disabled", "true")
		expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled()
	})

	it("keeps PayMongo selectable and preselected when the ENP has an active link", () => {
		paymentChannelsMock.enpPaymongoEnabled = true
		render(<BookingQuotePaymentContent appointment={baseAppointment} enabled idPrefix="gate-on" />)

		const paymongo = radioFor("paymongo")
		expect(paymongo).not.toHaveAttribute("aria-disabled", "true")
		expect(paymongo).toBeChecked()
		expect(screen.queryByText("This notary hasn't set up PayMongo yet.")).not.toBeInTheDocument()
	})
})

function radioFor(channel: string) {
	const radios = Array.from(document.querySelectorAll('[role="radio"]'))
	const label = Array.from(document.querySelectorAll("label[for]")).find(l => (l.getAttribute("for") || "").endsWith(`-channel-${channel}`))
	const id = label ? label.getAttribute("for") : null
	const input = id ? document.getElementById(id) : null
	const el = input && input.previousElementSibling && input.previousElementSibling.getAttribute("role") === "radio" ? input.previousElementSibling : null
	if (!el) throw new Error(`radio not found: ${channel} (${radios.length})`)
	return el
}

void within
