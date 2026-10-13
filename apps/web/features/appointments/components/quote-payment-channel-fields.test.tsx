import * as React from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { ExternalPaymentDetails } from "@repo/contracts"

import {
	QuotePaymentChannelFields,
	useQuotePaymentChannelDraft,
	type QuotePaymentSelection,
} from "./quote-payment-channel-fields"

function Harness({
	saved,
	onResolve,
}: {
	saved?: ExternalPaymentDetails | null
	onResolve: (selection: QuotePaymentSelection | null) => void
}) {
	const state = useQuotePaymentChannelDraft({ open: true, saved })
	return (
		<>
			<QuotePaymentChannelFields state={state} idPrefix="test" />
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
