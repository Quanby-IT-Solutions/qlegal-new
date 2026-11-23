import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { NOTARIAL_FEE_RETAINER_REMARK, type ClientBillingAvailableCompany } from "@repo/contracts"

import {
	BILLING_COMPANY_REQUIRED_MESSAGE,
	QuotePaymentChannelFields,
	quoteSendPaymentSelection,
	RETAINER_EXCEEDS_REMAINING_MESSAGE,
	RETAINER_REQUIRED_FOR_BILLING_MESSAGE,
	useQuotePaymentChannelDraft,
} from "./quote-payment-channel-fields"

function renderWithQuery(ui: React.ReactElement) {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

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
	allowBilling = true,
	allowInlineGrant = true,
	allowExternal = true,
	paymongoEnabled = true,
	altpaynetEnabled = true,
	onResolve,
}: {
	availableCompanies?: ClientBillingAvailableCompany[]
	showOutright?: boolean
	showWaiver?: boolean
	allowCash?: boolean
	allowBilling?: boolean
	allowInlineGrant?: boolean
	allowExternal?: boolean
	paymongoEnabled?: boolean
	altpaynetEnabled?: boolean
	onResolve: (value: ReturnType<ReturnType<typeof useQuotePaymentChannelDraft>["resolve"]>) => void
}) {
	const state = useQuotePaymentChannelDraft({
		open: true,
		saved: null,
		allowExternal,
		paymongoEnabled,
		altpaynetEnabled,
	})
	return (
		<>
			<QuotePaymentChannelFields
				state={state}
				showOutright={showOutright}
				showWaiver={showWaiver}
				allowCash={allowCash}
				allowBilling={allowBilling}
				allowInlineGrant={allowInlineGrant}
				allowExternal={allowExternal}
				paymongoEnabled={paymongoEnabled}
				altpaynetEnabled={altpaynetEnabled}
				availableCompanies={availableCompanies}
			/>
			<button type="button" onClick={() => onResolve(state.resolve())}>
				Resolve
			</button>
		</>
	)
}

describe("QuotePaymentChannelFields", () => {
	it("Certified True Copy quotes offer only online and cash (RON-126)", async () => {
		const onResolve = vi.fn()
		renderWithQuery(
			<Harness
				onResolve={onResolve}
				allowCash
				allowBilling={false}
				allowExternal={false}
				paymongoEnabled={false}
			/>
		)
		await userEvent.click(screen.getByRole("button", { name: "Resolve" }))
		await waitFor(() => expect(onResolve).toHaveBeenLastCalledWith({ paymentChannel: "altpaynet" }))
		expect(screen.getByRole("radio", { name: "Cash" })).toBeInTheDocument()
		expect(
			screen.queryByRole("radio", { name: "External (GCash, Maya, bank transfer)" })
		).not.toBeInTheDocument()
		expect(screen.queryByRole("radio", { name: /Billing arrangement/ })).not.toBeInTheDocument()
	})

	it("defaults to Credit / Debit Card (PayMongo)", () => {
		renderWithQuery(<Harness onResolve={vi.fn()} />)
		expect(
			screen.getByRole("radio", { name: /Credit or debit card via PayMongo/i })
		).toBeChecked()
		expect(
			screen.getByRole("radio", { name: /External \(GCash, Maya, bank transfer\)/i })
		).not.toBeChecked()
	})

	it("lists companies under billing arrangement and omits one-transaction", async () => {
		const user = userEvent.setup()
		renderWithQuery(<Harness onResolve={vi.fn()} />)
		await user.click(screen.getByRole("radio", { name: /Billing arrangement \(paid outside/i }))
		expect(screen.getByRole("combobox", { name: "Billing company" })).toHaveTextContent(
			/Acme Holdings.*₱20,000 left/
		)
		expect(screen.queryByRole("radio", { name: "One transaction" })).not.toBeInTheDocument()
		expect(screen.queryByRole("radio", { name: "Monthly retainer" })).not.toBeInTheDocument()
	})

	it("shows the fixed retainer remark under billing arrangement when the quote is above ₱0", async () => {
		const user = userEvent.setup()
		renderWithQuery(<Harness showOutright onResolve={vi.fn()} />)
		await user.click(screen.getByRole("radio", { name: /Billing arrangement \(paid outside/i }))
		expect(screen.getByText(NOTARIAL_FEE_RETAINER_REMARK)).toBeVisible()
	})

	it("hides billing arrangement on ₱0 quotes and shows waive only", () => {
		renderWithQuery(<Harness showOutright={false} showWaiver onResolve={vi.fn()} />)
		expect(
			screen.queryByRole("radio", { name: /Billing arrangement \(paid outside/i })
		).not.toBeInTheDocument()
		expect(screen.getByRole("radio", { name: "Waive notarial fee" })).toBeChecked()
	})

	it("still shows billing arrangement when the quote is above ₱0", () => {
		renderWithQuery(<Harness showOutright onResolve={vi.fn()} />)
		expect(
			screen.getByRole("radio", { name: /Billing arrangement \(paid outside/i })
		).toBeInTheDocument()
	})

	it("keeps billing enabled and shows the inline retainer form when no companies exist", async () => {
		const user = userEvent.setup()
		renderWithQuery(<Harness availableCompanies={[]} onResolve={vi.fn()} />)
		const billing = screen.getByRole("radio", { name: /Billing arrangement \(paid outside/i })
		expect(billing).not.toHaveAttribute("aria-disabled", "true")
		await user.click(billing)
		expect(screen.getByLabelText("Company name")).toBeVisible()
		expect(screen.getByLabelText("Monthly amount (PHP)")).toBeVisible()
		expect(screen.getByRole("button", { name: "Save company retainer" })).toBeVisible()
	})

	it("lets solo ENPs add another company retainer when companies already exist", async () => {
		const user = userEvent.setup()
		renderWithQuery(<Harness availableCompanies={[COMPANY]} onResolve={vi.fn()} />)
		await user.click(screen.getByRole("radio", { name: /Billing arrangement \(paid outside/i }))
		expect(screen.getByRole("combobox", { name: "Billing company" })).toBeVisible()
		expect(screen.queryByLabelText("Company name")).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Add company retainer" }))
		expect(screen.getByLabelText("Company name")).toBeVisible()
		expect(screen.getByLabelText("Monthly amount (PHP)")).toBeVisible()
		expect(screen.getByRole("button", { name: "Save company retainer" })).toBeVisible()
		expect(screen.getByText(/or add another below/i)).toBeVisible()
	})

	it("hides add-company-retainer for firm ENPs when companies already exist", async () => {
		const user = userEvent.setup()
		renderWithQuery(
			<Harness availableCompanies={[COMPANY]} allowInlineGrant={false} onResolve={vi.fn()} />
		)
		await user.click(screen.getByRole("radio", { name: /Billing arrangement \(paid outside/i }))
		expect(screen.getByRole("combobox", { name: "Billing company" })).toBeVisible()
		expect(screen.queryByRole("button", { name: "Add company retainer" })).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Company name")).not.toBeInTheDocument()
	})

	it("hides the inline grant form for firm ENPs and tells them to ask their firm admin", async () => {
		const user = userEvent.setup()
		renderWithQuery(
			<Harness availableCompanies={[]} allowInlineGrant={false} onResolve={vi.fn()} />
		)
		await user.click(screen.getByRole("radio", { name: /Billing arrangement \(paid outside/i }))
		expect(screen.queryByLabelText("Company name")).not.toBeInTheDocument()
		expect(screen.getByText(/Ask your firm admin to set up a billing arrangement/i)).toBeVisible()
	})

	it("hides billing arrangement for consultation quotes", () => {
		renderWithQuery(<Harness allowBilling={false} onResolve={vi.fn()} />)
		expect(
			screen.queryByRole("radio", { name: /Billing arrangement \(paid outside/i })
		).not.toBeInTheDocument()
		expect(screen.queryByRole("radio", { name: "Waive notarial fee" })).not.toBeInTheDocument()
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

	it("sends a ₱0 consultation without a waive or billing choice", () => {
		expect(
			quoteSendPaymentSelection({
				totalPhp: 0,
				selection: null,
				availableCompanies: [],
				isConsultation: true,
			})
		).toEqual({ ok: true, payment: { paymentChannel: "altpaynet" } })
	})

	it("requires waive for a ₱0 notarization", () => {
		expect(
			quoteSendPaymentSelection({ totalPhp: 0, selection: null, availableCompanies: [] })
		).toEqual({ ok: false, message: "Choose waive for a ₱0 quote." })
	})

	it("rejects billing arrangement for a ₱0 notarization", () => {
		expect(
			quoteSendPaymentSelection({
				totalPhp: 0,
				selection: { paymentChannel: "billing_arrangement", billingCompanyId: "company-1" },
				availableCompanies: [COMPANY],
			})
		).toEqual({ ok: false, message: "Choose waive for a ₱0 quote." })
	})

	it("accepts waive for a ₱0 notarization", () => {
		expect(
			quoteSendPaymentSelection({
				totalPhp: 0,
				selection: { paymentChannel: "waived" },
				availableCompanies: [],
			})
		).toEqual({ ok: true, payment: { paymentChannel: "waived" } })
	})
})
