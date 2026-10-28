import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import type { ClientBillingAvailableCompany } from "@repo/contracts"

import {
	BILLING_COMPANY_REQUIRED_MESSAGE,
	QuotePaymentChannelFields,
	quoteSendPaymentSelection,
	RETAINER_EXCEEDS_REMAINING_MESSAGE,
	RETAINER_REQUIRED_FOR_BILLING_MESSAGE,
	useQuotePaymentChannelDraft,
} from "./quote-payment-channel-fields"

const COMPANY: ClientBillingAvailableCompany = {
	id: "company-1",
	companyName: "Acme Holdings",
	status: "active",
	activeRetainer: {
		id: "ret-1",
		accountId: "company-1",
		monthlyAmountPhp: 20_000,
		coverage: "Corporate docs",
		startsAt: "2026-01-01T00:00:00.000Z",
		endsAt: null,
		status: "active",
		usedPhp: 0,
		remainingPhp: 20_000,
	},
}

function Harness({
	availableCompanies = [COMPANY],
	showOutright = true,
	showWaiver = false,
	allowCash = false,
	onResolve,
}: {
	availableCompanies?: ClientBillingAvailableCompany[]
	showOutright?: boolean
	showWaiver?: boolean
	allowCash?: boolean
	onResolve: (value: ReturnType<ReturnType<typeof useQuotePaymentChannelDraft>["resolve"]>) => void
}) {
	const state = useQuotePaymentChannelDraft({ open: true, saved: null })
	return (
		<>
			<QuotePaymentChannelFields
				state={state}
				showOutright={showOutright}
				showWaiver={showWaiver}
				allowCash={allowCash}
				availableCompanies={availableCompanies}
			/>
			<button type="button" onClick={() => onResolve(state.resolve())}>
				Resolve
			</button>
		</>
	)
}

describe("QuotePaymentChannelFields", () => {
	it("lists companies under billing arrangement and omits one-transaction", async () => {
		const user = userEvent.setup()
		render(<Harness onResolve={vi.fn()} />)
		await user.click(
			screen.getByRole("radio", { name: /Billing arrangement \(paid outside/i })
		)
		expect(screen.getByRole("combobox", { name: "Billing company" })).toHaveTextContent(
			/Acme Holdings.*₱20,000 left/
		)
		expect(screen.queryByRole("radio", { name: "One transaction" })).not.toBeInTheDocument()
		expect(screen.queryByRole("radio", { name: "Monthly retainer" })).not.toBeInTheDocument()
	})

	it("disables billing when no companies have a retainer", () => {
		render(<Harness availableCompanies={[]} onResolve={vi.fn()} />)
		expect(
			screen.getByRole("radio", { name: /Billing arrangement \(paid outside/i })
		).toHaveAttribute("aria-disabled", "true")
	})
})

describe("quoteSendPaymentSelection", () => {
	it("requires a company for billing arrangement", () => {
		expect(
			quoteSendPaymentSelection({
				totalPhp: 1500,
				selection: { paymentChannel: "billing_arrangement", billingCompanyId: "" },
				availableCompanies: [COMPANY],
			})
		).toEqual({ ok: false, message: BILLING_COMPANY_REQUIRED_MESSAGE })
	})

	it("rejects fees above the company retainer remaining", () => {
		const result = quoteSendPaymentSelection({
			totalPhp: 25_000,
			selection: { paymentChannel: "billing_arrangement", billingCompanyId: "company-1" },
			availableCompanies: [COMPANY],
		})
		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.message).toContain(RETAINER_EXCEEDS_REMAINING_MESSAGE)
		}
	})

	it("accepts a company retainer draw", () => {
		expect(
			quoteSendPaymentSelection({
				totalPhp: 1500,
				selection: { paymentChannel: "billing_arrangement", billingCompanyId: "company-1" },
				availableCompanies: [COMPANY],
			})
		).toEqual({
			ok: true,
			payment: { paymentChannel: "billing_arrangement", billingCompanyId: "company-1" },
			billingCompanyId: "company-1",
		})
	})

	it("prompts to grant a company when none are available", () => {
		expect(
			quoteSendPaymentSelection({
				totalPhp: 1500,
				selection: { paymentChannel: "billing_arrangement", billingCompanyId: "missing" },
				availableCompanies: [],
			})
		).toEqual({ ok: false, message: RETAINER_REQUIRED_FOR_BILLING_MESSAGE })
	})
})
