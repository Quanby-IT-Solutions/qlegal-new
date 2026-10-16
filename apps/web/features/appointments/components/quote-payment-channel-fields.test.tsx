import * as React from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type {
	ClientBillingAccount,
	ClientBillingEligibility,
	ExternalPaymentDetails,
} from "@repo/contracts"

import {
	QuotePaymentChannelFields,
	useQuotePaymentChannelDraft,
	type QuotePaymentSelection,
} from "./quote-payment-channel-fields"

function Harness({
	saved,
	onResolve,
	eligibility,
}: {
	saved?: ExternalPaymentDetails | null
	onResolve: (selection: QuotePaymentSelection | null) => void
	eligibility?: ClientBillingEligibility | null
}) {
	const state = useQuotePaymentChannelDraft({ open: true, saved })
	return (
		<>
			<QuotePaymentChannelFields state={state} idPrefix="test" eligibility={eligibility} />
			<button type="button" onClick={() => onResolve(state.resolve())}>
				Resolve
			</button>
		</>
	)
}

const SAVED: ExternalPaymentDetails = {
	method: "gcash",
	accountName: "Juan Dela Cruz",
	accountNumber: "09171234567",
}

describe("QuotePaymentChannelFields", () => {
	it("defaults to AltPayNet when nothing is saved", async () => {
		const user = userEvent.setup()
		const onResolve = vi.fn()
		render(<Harness onResolve={onResolve} />)

		expect(screen.queryByLabelText("Account name")).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Resolve" }))
		expect(onResolve).toHaveBeenCalledWith({ paymentChannel: "altpaynet" })
	})

	it("prefills saved details and selects external", async () => {
		const user = userEvent.setup()
		const onResolve = vi.fn()
		render(<Harness saved={SAVED} onResolve={onResolve} />)

		expect(screen.getByLabelText("Account name")).toHaveValue("Juan Dela Cruz")
		expect(screen.getByLabelText("Mobile number")).toHaveValue("09171234567")
		await user.click(screen.getByRole("button", { name: "Resolve" }))
		expect(onResolve).toHaveBeenCalledWith({ paymentChannel: "external", externalPayment: SAVED })
	})

	it("shows field errors and blocks an invalid mobile number", async () => {
		const user = userEvent.setup()
		const onResolve = vi.fn()
		render(<Harness onResolve={onResolve} />)

		await user.click(screen.getByRole("radio", { name: "External (GCash, Maya, bank transfer)" }))
		await user.type(screen.getByLabelText("Account name"), "Juan Dela Cruz")
		await user.type(screen.getByLabelText("Mobile number"), "12345")
		await user.click(screen.getByRole("button", { name: "Resolve" }))

		expect(onResolve).toHaveBeenCalledWith(null)
		expect(screen.getByText("Mobile number must be in 09XXXXXXXXX format")).toBeInTheDocument()
	})

	it("strips spaces from the number before validating", async () => {
		const user = userEvent.setup()
		const onResolve = vi.fn()
		render(<Harness saved={{ ...SAVED, accountNumber: "0917 123 4567" }} onResolve={onResolve} />)

		await user.click(screen.getByRole("button", { name: "Resolve" }))
		expect(onResolve).toHaveBeenCalledWith({ paymentChannel: "external", externalPayment: SAVED })
	})
})

const BILLING_ACCOUNT: ClientBillingAccount = {
	id: "acc-1",
	enpUserId: "enp-1",
	enpName: "Atty. Reyes",
	clientUserId: "client-1",
	clientName: "Juan Dela Cruz",
	clientEmail: null,
	status: "active",
	termsDays: 15,
	creditLimitPhp: null,
	notes: null,
	unbilledPhp: 0,
	outstandingPhp: 0,
	hasOverdueStatement: false,
	pendingPaymentCount: 0,
	createdAt: "2026-10-01T00:00:00.000Z",
}

const BILLING_RADIO = "Billing arrangement (bill to client's account)"

describe("QuotePaymentChannelFields billing arrangement", () => {
	it("hides the option when eligibility is not provided", () => {
		render(<Harness onResolve={vi.fn()} />)
		expect(screen.queryByRole("radio", { name: BILLING_RADIO })).not.toBeInTheDocument()
	})

	it("lets the ENP bill an eligible client and shows their terms", async () => {
		const user = userEvent.setup()
		const onResolve = vi.fn()
		render(
			<Harness
				onResolve={onResolve}
				eligibility={{ eligible: true, reason: null, account: BILLING_ACCOUNT }}
			/>
		)

		expect(screen.getByText(/due 15 days after issue/)).toBeInTheDocument()
		await user.click(screen.getByRole("radio", { name: BILLING_RADIO }))
		await user.click(screen.getByRole("button", { name: "Resolve" }))
		expect(onResolve).toHaveBeenCalledWith({ paymentChannel: "billing_arrangement" })
	})

	it("disables the option and explains why for an ineligible client", () => {
		render(
			<Harness
				onResolve={vi.fn()}
				eligibility={{ eligible: false, reason: "overdue", account: BILLING_ACCOUNT }}
			/>
		)

		expect(screen.getByRole("radio", { name: BILLING_RADIO })).toHaveAttribute("aria-disabled", "true")
		expect(screen.getByText("Client has an overdue statement.")).toBeInTheDocument()
	})

	it("shows a loading hint while eligibility is being checked", () => {
		render(<Harness onResolve={vi.fn()} eligibility={null} />)
		expect(screen.getByText("Checking the client's billing account...")).toBeInTheDocument()
	})
})
