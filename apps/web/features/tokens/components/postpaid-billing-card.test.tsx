import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { PostpaidStatement, PostpaidSummary } from "@repo/contracts"

import { PostpaidBillingCard } from "./postpaid-billing-card"

const openStatement: PostpaidStatement = {
	id: "st-1",
	userId: "enp-1",
	workspaceSubOrgId: "ws-1",
	billingScope: "personal",
	periodStart: "2026-09-01T00:00:00.000Z",
	periodEnd: "2026-10-01T00:00:00.000Z",
	periodLabel: "September 2026",
	usageTokens: 10,
	subtotalPhp: 500,
	vatPhp: 60,
	amountPhp: 560,
	amountPaidPhp: 0,
	amountRemainingPhp: 560,
	status: "issued",
	billerooInvoiceReference: null,
	paymentIntentId: null,
	externalPayment: null,
	issuedAt: "2026-10-01T00:00:00.000Z",
	dueAt: "2026-10-16T00:00:00.000Z",
	paidAt: null,
	settledAt: null,
	createdAt: "2026-10-01T00:00:00.000Z",
}

function summary(overrides: Partial<PostpaidSummary> = {}): PostpaidSummary {
	return {
		enabled: true,
		active: true,
		statementPaymentsEnabled: true,
		billingScope: "personal",
		canPayOpenStatement: true,
		suspended: false,
		suspendedAt: null,
		unbilledTokens: 2,
		unbilledPhp: 100,
		unbilledVatPhp: 12,
		unbilledTotalPhp: 112,
		currentPeriodStart: "2026-10-01T00:00:00.000Z",
		currentPeriodEnd: "2026-11-01T00:00:00.000Z",
		currentPeriodLabel: "October 2026",
		dueDayOfMonth: 10,
		openStatement,
		creditLimitTokens: 1000,
		outstandingTokens: 12,
		remainingTokens: 988,
		nearLimit: false,
		pendingReloadRequest: null,
		...overrides,
	}
}

let summaryData: PostpaidSummary | undefined
let summaryPending = false
let summaryError = false
const summaryRefetch = vi.fn()

vi.mock("next/link", () => ({
	default: ({ children, href }: { children: React.ReactNode; href: string }) => (
		<a href={href}>{children}</a>
	),
}))
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock("./external-token-purchase-panel", () => ({
	ExternalTokenPurchasePanel: () => <div>Proof panel</div>,
}))
vi.mock("./postpaid-reload-request", () => ({
	PostpaidReloadAction: () => null,
}))
vi.mock("../api/tokens.hooks", () => ({
	usePostpaidSummaryQuery: () => ({
		data: summaryData,
		isPending: summaryPending,
		isError: summaryError,
		refetch: summaryRefetch,
	}),
	usePostpaidStatementsQuery: () => ({ data: { items: [], total: 0 } }),
	usePostpaidRealtimeSync: () => {},
	useStartPostpaidBankTransferMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))

describe("PostpaidBillingCard", () => {
	beforeEach(() => {
		summaryData = summary()
		summaryPending = false
		summaryError = false
		summaryRefetch.mockReset()
	})

	it("hides pay CTA when firm usage is billed to the firm admin", () => {
		summaryData = summary({
			billingScope: "firm",
			canPayOpenStatement: false,
			openStatement: { ...openStatement, billingScope: "firm", userId: "admin-1" },
		})
		render(<PostpaidBillingCard />)
		expect(screen.getByText("Billed to your firm")).toBeTruthy()
		expect(screen.queryByRole("button", { name: /Pay by bank transfer/i })).toBeNull()
		expect(screen.getByText(/This statement is billed to your firm admin/i)).toBeTruthy()
	})

	it("shows usage and the pay CTA when statement payment is enabled", () => {
		render(<PostpaidBillingCard />)

		expect(screen.getByText("Postpaid")).toBeInTheDocument()
		expect(screen.getByText("View usage")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Pay by bank transfer/i })).toBeInTheDocument()
	})

	it("keeps usage visible but hides the pay CTA when statement payment is off", () => {
		summaryData = summary({ statementPaymentsEnabled: false })
		render(<PostpaidBillingCard />)

		expect(screen.getByText("Postpaid")).toBeInTheDocument()
		expect(screen.getByText("View usage")).toBeInTheDocument()
		expect(
			screen.getByText(/Pay this statement using the billing statement sent separately/i)
		).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /Pay by bank transfer/i })).not.toBeInTheDocument()
	})

	it("hides the in-flight proof panel and bank details when statement payment is off", () => {
		summaryData = summary({
			statementPaymentsEnabled: false,
			openStatement: {
				...openStatement,
				paymentIntentId: "pi-1",
				externalPayment: {
					proofStatus: "awaiting_proof",
					referenceNo: null,
					proofSubmittedAt: null,
					rejectionReason: null,
					hasProof: false,
				},
			},
		})
		render(<PostpaidBillingCard />)

		expect(screen.queryByText("Proof panel")).not.toBeInTheDocument()
		expect(
			screen.getByText(/Pay this statement using the billing statement sent separately/i)
		).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /Pay by bank transfer/i })).not.toBeInTheDocument()
	})

	it("shows a loading shell while the summary is pending", () => {
		summaryData = undefined
		summaryPending = true
		render(<PostpaidBillingCard />)

		expect(screen.getByText("Postpaid")).toBeInTheDocument()
		expect(screen.getByText("Loading postpaid…")).toBeInTheDocument()
		expect(screen.queryByText("View usage")).not.toBeInTheDocument()
	})

	it("shows retry and View usage when the summary fails to load", async () => {
		summaryData = undefined
		summaryError = true
		render(<PostpaidBillingCard />)

		expect(screen.getByText(/Could not load postpaid usage/i)).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "View usage" })).toHaveAttribute(
			"href",
			"/tokens/usage"
		)
		await userEvent.click(screen.getByRole("button", { name: "Retry" }))
		expect(summaryRefetch).toHaveBeenCalled()
	})

	it("stays hidden when postpaid surfaces are disabled", () => {
		summaryData = summary({ enabled: false })
		const { container } = render(<PostpaidBillingCard />)
		expect(container).toBeEmptyDOMElement()
	})
})
