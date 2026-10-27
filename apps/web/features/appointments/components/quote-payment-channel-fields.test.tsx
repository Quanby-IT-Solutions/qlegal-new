import * as React from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { ClientBillingEligibility, ExternalPaymentDetails } from "@repo/contracts"

import {
	QuotePaymentChannelFields,
	quoteRetainerDraft,
	quoteSendPaymentSelection,
	useQuotePaymentChannelDraft,
	type QuotePaymentSelection,
} from "./quote-payment-channel-fields"

const ELIGIBLE_BILLING: ClientBillingEligibility = {
	eligible: true,
	reason: null,
	account: {
		id: "acct-1",
		enpUserId: "enp-1",
		enpName: "Atty. Test",
		clientUserId: "client-1",
		clientName: "Client",
		clientEmail: "client@example.com",
		status: "active",
		termsDays: 30,
		notes: null,
		arrangementUnbilledPhp: 0,
		platformDuePhp: 0,
		companyName: "Acme Holdings",
		activeRetainer: {
			id: "ret-1",
			accountId: "acct-1",
			monthlyAmountPhp: 20000,
			coverage: "Notarial acts",
			startsAt: "2026-01-01T00:00:00.000Z",
			endsAt: null,
			status: "active",
			usedPhp: 2800,
			remainingPhp: 17200,
		},
		createdAt: "2026-01-01T00:00:00.000Z",
	},
}

function Harness({
	saved,
	altpaynetEnabled = true,
	allowCash = false,
	showOutright = true,
	showWaiver = false,
	eligibility,
	onResolve,
}: {
	saved?: ExternalPaymentDetails | null
	altpaynetEnabled?: boolean
	allowCash?: boolean
	showOutright?: boolean
	showWaiver?: boolean
	eligibility?: ClientBillingEligibility | null
	onResolve: (selection: QuotePaymentSelection | null) => void
}) {
	const state = useQuotePaymentChannelDraft({ open: true, saved, altpaynetEnabled })
	return (
		<>
			<QuotePaymentChannelFields
				state={state}
				idPrefix="test"
				altpaynetEnabled={altpaynetEnabled}
				allowCash={allowCash}
				showOutright={showOutright}
				showWaiver={showWaiver}
				eligibility={eligibility}
			/>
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
	it("resolves cash when the notary chooses it", async () => {
		const user = userEvent.setup()
		const onResolve = vi.fn()
		render(<Harness allowCash onResolve={onResolve} />)

		await user.click(screen.getByRole("radio", { name: "Cash" }))
		await user.click(screen.getByRole("button", { name: "Resolve" }))
		expect(onResolve).toHaveBeenCalledWith({ paymentChannel: "cash" })
	})

	it("defaults to AltPayNet when nothing is saved", async () => {
		const user = userEvent.setup()
		const onResolve = vi.fn()
		render(<Harness onResolve={onResolve} />)

		expect(screen.queryByLabelText("Account name")).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Resolve" }))
		expect(onResolve).toHaveBeenCalledWith({ paymentChannel: "altpaynet" })
	})

	it("moves the selection to external when AltPayNet is off", async () => {
		const user = userEvent.setup()
		const onResolve = vi.fn()
		render(<Harness altpaynetEnabled={false} onResolve={onResolve} />)

		expect(screen.queryByRole("radio", { name: "AltPayNet e-invoice" })).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Resolve" }))
		expect(onResolve).toHaveBeenCalledWith(null)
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

	it("keeps Cash and External available after selecting billing arrangement when showOutright is on", async () => {
		const user = userEvent.setup()
		const onResolve = vi.fn()
		render(
			<Harness
				allowCash
				showOutright
				eligibility={ELIGIBLE_BILLING}
				onResolve={onResolve}
			/>
		)

		await user.click(
			screen.getByRole("radio", { name: /Billing arrangement \(paid outside/i })
		)
		expect(screen.getByRole("radio", { name: "Cash" })).toBeInTheDocument()
		expect(
			screen.getByRole("radio", { name: "External (GCash, Maya, bank transfer)" })
		).toBeInTheDocument()
		expect(screen.getByRole("radio", { name: "Monthly retainer" })).toBeInTheDocument()

		await user.click(screen.getByRole("radio", { name: "Cash" }))
		await user.click(screen.getByRole("button", { name: "Resolve" }))
		expect(onResolve).toHaveBeenCalledWith({ paymentChannel: "cash" })
	})

	it("shows the retainer remaining pool when an active retainer exists", async () => {
		const user = userEvent.setup()
		render(
			<Harness allowCash showOutright eligibility={ELIGIBLE_BILLING} onResolve={vi.fn()} />
		)

		await user.click(
			screen.getByRole("radio", { name: /Billing arrangement \(paid outside/i })
		)
		expect(screen.getByText(/₱17,200 of ₱20,000 left this month/i)).toBeInTheDocument()
	})
})

describe("quoteSendPaymentSelection", () => {
	it("accepts a retainer-backed billing arrangement without an outside amount", () => {
		expect(
			quoteSendPaymentSelection({
				totalPhp: 0,
				selection: { paymentChannel: "billing_arrangement" },
				billingEligible: true,
				hasActiveRetainer: true,
				billingArrangementKind: "retainer",
			})
		).toEqual({
			ok: true,
			payment: { paymentChannel: "billing_arrangement" },
		})
	})

	it("accepts a retainer billing arrangement when document fees are within the remaining pool", () => {
		expect(
			quoteSendPaymentSelection({
				totalPhp: 1500,
				selection: { paymentChannel: "billing_arrangement" },
				billingEligible: true,
				hasActiveRetainer: true,
				billingArrangementKind: "retainer",
				retainerRemainingPhp: 7200,
			})
		).toEqual({
			ok: true,
			payment: { paymentChannel: "billing_arrangement" },
		})
	})

	it("refuses a retainer billing arrangement when document fees exceed remaining", () => {
		const result = quoteSendPaymentSelection({
			totalPhp: 8000,
			selection: { paymentChannel: "billing_arrangement" },
			billingEligible: true,
			hasActiveRetainer: true,
			billingArrangementKind: "retainer",
			retainerRemainingPhp: 7200,
		})
		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toMatch(/exceed the retainer remaining/i)
		}
	})

	it("accepts a one-transaction billing arrangement with document book prices", () => {
		expect(
			quoteSendPaymentSelection({
				totalPhp: 1500,
				selection: { paymentChannel: "billing_arrangement" },
				billingEligible: true,
				hasActiveRetainer: false,
				billingArrangementKind: "one_transaction",
			})
		).toEqual({
			ok: true,
			payment: { paymentChannel: "billing_arrangement" },
			externalPaidFeePhp: 1500,
		})
	})

	it("refuses a one-transaction billing arrangement without document book prices", () => {
		const result = quoteSendPaymentSelection({
			totalPhp: 0,
			selection: { paymentChannel: "billing_arrangement" },
			billingEligible: true,
			hasActiveRetainer: false,
			billingArrangementKind: "one_transaction",
		})
		expect(result.ok).toBe(false)
	})

	it("accepts a waived quote without an outside amount", () => {
		expect(
			quoteSendPaymentSelection({
				totalPhp: 0,
				selection: { paymentChannel: "waived" },
				billingEligible: false,
				hasActiveRetainer: false,
			})
		).toEqual({ ok: true, payment: { paymentChannel: "waived" } })
	})

	it("refuses a waiver when the client still owes a platform fee", () => {
		const result = quoteSendPaymentSelection({
			totalPhp: 1500,
			selection: { paymentChannel: "waived" },
			billingEligible: false,
			hasActiveRetainer: false,
		})
		expect(result.ok).toBe(false)
	})

	it("refuses a quote statement at ₱0", () => {
		const result = quoteSendPaymentSelection({
			totalPhp: 0,
			selection: { paymentChannel: "altpaynet" },
			billingEligible: false,
			hasActiveRetainer: false,
		})
		expect(result.ok).toBe(false)
	})

	it("refuses a retainer billing arrangement when no retainer is active", () => {
		const result = quoteSendPaymentSelection({
			totalPhp: 0,
			selection: { paymentChannel: "billing_arrangement" },
			billingEligible: true,
			hasActiveRetainer: false,
			billingArrangementKind: "retainer",
		})
		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toBe(
				"Set a monthly retainer on this client's billing account first."
			)
		}
	})

	it("still requires payment details for an external quote above ₱0", () => {
		expect(
			quoteSendPaymentSelection({
				totalPhp: 1500,
				selection: { paymentChannel: "altpaynet" },
				billingEligible: false,
				hasActiveRetainer: false,
			})
		).toEqual({ ok: true, payment: { paymentChannel: "altpaynet" } })
	})
})

describe("quoteRetainerDraft", () => {
	it("parses a complete retainer", () => {
		expect(
			quoteRetainerDraft({
				monthlyAmountPhp: "20000",
				coverage: "  secretaries cert  ",
				startsOn: "2026-10-01",
				companyName: "  Acme  ",
			})
		).toEqual({
			ok: true,
			monthlyAmountPhp: 20000,
			coverage: "secretaries cert",
			startsOn: "2026-10-01",
			companyName: "Acme",
		})
	})

	it("rejects a missing amount, coverage, or start date", () => {
		expect(
			quoteRetainerDraft({
				monthlyAmountPhp: "",
				coverage: "Certificates",
				startsOn: "2026-10-01",
				companyName: "",
			}).ok
		).toBe(false)
		expect(
			quoteRetainerDraft({
				monthlyAmountPhp: "20000",
				coverage: "  ",
				startsOn: "2026-10-01",
				companyName: "",
			}).ok
		).toBe(false)
		expect(
			quoteRetainerDraft({
				monthlyAmountPhp: "20000",
				coverage: "Certificates",
				startsOn: "",
				companyName: "",
			}).ok
		).toBe(false)
	})

	it("requires company when asked", () => {
		expect(
			quoteRetainerDraft(
				{
					monthlyAmountPhp: "20000",
					coverage: "Certificates",
					startsOn: "2026-10-01",
					companyName: "",
				},
				{ requireCompany: true }
			).ok
		).toBe(false)
	})
})
