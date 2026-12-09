import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { TokenPurchaseStatus } from "@repo/contracts"

import { TokensContent } from "./tokens-content"

const createExternalMutate = vi.fn()
const autoCheckout = vi.fn()
let externalStatus: TokenPurchaseStatus | undefined

const prepaidBalance = { availableTokens: 5, tokenDebt: 0, outstandingDebts: [] }
const balanceQ: { data: Record<string, unknown>; isError: boolean; refetch: () => void } = {
	data: prepaidBalance,
	isError: false,
	refetch: vi.fn(),
}

function postpaidBalance(overrides: Record<string, unknown> = {}) {
	return {
		...prepaidBalance,
		postpaid: {
			active: true,
			enabled: true,
			suspended: false,
			unbilledTokens: 0,
			unbilledPhp: 0,
			creditLimitTokens: 1000,
			remainingTokens: 1000,
			nearLimit: false,
			...overrides,
		},
	}
}
const idleQuery = { data: undefined, refetch: vi.fn() }
const profile = { tokenPurchaseModuleEnabled: true, paymentsModuleEnabled: true }
const idleMutation = { mutate: vi.fn(), mutateAsync: vi.fn(), reset: vi.fn(), isPending: false }
const queryClient = { invalidateQueries: vi.fn(), setQueryData: vi.fn() }

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }))
vi.mock("next/link", () => ({
	default: ({ children, href }: { children: React.ReactNode; href: string }) => (
		<a href={href}>{children}</a>
	),
}))
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => queryClient }))
vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}))
vi.mock("@/core/hooks/use-auto-tlpe-payment-link", () => ({
	useAutoSinglePaymentLink: (opts: { enabled: boolean }) => {
		autoCheckout(opts.enabled)
		return { paymentUrl: null, linkReady: false, preparing: false, checkoutError: null }
	},
}))
vi.mock("@/core/hooks/use-refetch-on-payment-return", () => ({
	useRefetchOnPaymentReturn: () => {},
}))
vi.mock("@/services/ws/ws-client", () => ({ subscribeQlegalEvent: () => () => {} }))
vi.mock("@/features/appointments/components/meeting/meeting-payment-panel", () => ({
	MeetingPaymentLinkDisplay: () => null,
}))
vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: profile }),
}))
vi.mock("@/features/sub-org-tokens/api/sub-org-tokens.hooks", () => ({
	useMyEnpGrantRequestsQuery: () => ({ data: undefined }),
	useCreateEnpGrantRequestMutation: () => idleMutation,
}))
vi.mock("./token-purchase-supplement-dialog", () => ({ TokenPurchaseSupplementDialog: () => null }))
vi.mock("./postpaid-billing-card", () => ({ PostpaidBillingCard: () => null }))
vi.mock("./notario-billing-invoices-card", () => ({ NotarioBillingInvoicesCard: () => null }))
vi.mock("../api/tokens.hooks", () => ({
	OPEN_EXTERNAL_TOKEN_PURCHASE_QUERY_KEY: ["tokens", "external-purchase", "open"],
	clearStoredLastTokenPurchaseIntentId: vi.fn(),
	patchTokenBalanceCache: vi.fn(),
	readStoredLastTokenPurchaseIntentId: () => null,
	storeLastTokenPurchaseIntentId: vi.fn(),
	tokenPurchaseStatusQueryKey: (id: string) => ["tokens", "purchase", id],
	useTokenBalanceQuery: () => balanceQ,
	useCreateTokenPurchaseMutation: () => idleMutation,
	useOpenExternalTokenPurchaseQuery: () => ({ data: { purchase: null } }),
	useCreateExternalTokenPurchaseMutation: () => ({ ...idleMutation, mutate: createExternalMutate }),
	useTokenPurchaseReturnFromAltPayNet: () => {},
	useTokenPurchaseStatusQuery: (id: string | null) =>
		id === "pi-ext" ? { data: externalStatus, refetch: vi.fn() } : idleQuery,
	useSubmitExternalTokenPurchaseProofMutation: () => idleMutation,
	useCancelExternalTokenPurchaseMutation: () => idleMutation,
}))

function awaitingProofStatus(): TokenPurchaseStatus {
	return {
		paymentIntentId: "pi-ext",
		status: "pending",
		paid: false,
		amountPhp: 500,
		tokensToCredit: 10,
		checkoutUrl: null,
		qrCode: null,
		selectedPaymentBrand: "Bank transfer to Quanby",
		billerooInvoiceReference: null,
		billerooPaymentEmail: null,
		externalPayment: {
			proofStatus: "awaiting_proof",
			referenceNo: null,
			proofSubmittedAt: null,
			rejectionReason: null,
			hasProof: false,
		},
	} as TokenPurchaseStatus
}

async function openBuyDialog() {
	render(<TokensContent role="enp" />)
	await userEvent.click(screen.getByRole("button", { name: "Increase Qredits" }))
}

describe("TokensContent postpaid", () => {
	beforeEach(() => {
		balanceQ.data = prepaidBalance
	})

	it("hides Increase Qredits while postpaid is active", () => {
		balanceQ.data = postpaidBalance()
		render(<TokensContent role="enp" />)

		expect(screen.queryByRole("button", { name: "Increase Qredits" })).not.toBeInTheDocument()
		expect(screen.getByText("Available postpaid Qredits")).toBeInTheDocument()
		expect(screen.getByText("1,005")).toBeInTheDocument()
		expect(screen.getByText("Includes 5 Qredits from your balance")).toBeInTheDocument()
	})

	it("shows View usage on the balance card while postpaid is active", () => {
		balanceQ.data = postpaidBalance()
		render(<TokensContent role="enp" variant="summary" />)

		expect(screen.getByRole("link", { name: "View usage" })).toHaveAttribute(
			"href",
			"/tokens/usage"
		)
		expect(screen.queryByRole("button", { name: "Increase Qredits" })).not.toBeInTheDocument()
	})

	it("hides Increase Qredits when the postpaid limit is reached", () => {
		balanceQ.data = postpaidBalance({ remainingTokens: 0 })
		render(<TokensContent role="enp" />)

		expect(screen.queryByRole("button", { name: "Increase Qredits" })).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "View usage" })).toBeInTheDocument()
		expect(screen.getByText("Postpaid limit reached")).toBeInTheDocument()
	})

	it("hides Increase Qredits while postpaid is paused and keeps View usage", () => {
		balanceQ.data = postpaidBalance({ active: false, suspended: true, enabled: true })
		render(<TokensContent role="enp" />)

		expect(screen.queryByRole("button", { name: "Increase Qredits" })).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "View usage" })).toBeInTheDocument()
	})
})

describe("TokensContent payment method", () => {
	beforeEach(() => {
		balanceQ.data = prepaidBalance
		profile.paymentsModuleEnabled = true
		createExternalMutate.mockReset()
		autoCheckout.mockReset()
		externalStatus = undefined
	})

	it("defaults to AltPayNet and offers a bank transfer to Quanby", async () => {
		await openBuyDialog()

		expect(screen.getByRole("radio", { name: /AltPayNet/ })).toHaveAttribute("aria-checked", "true")
		expect(screen.getByRole("radio", { name: /Bank transfer to Quanby/ })).toHaveAttribute(
			"aria-checked",
			"false"
		)
		expect(screen.getByText(/Confirming sends a verification email/)).toBeInTheDocument()
	})

	it("hides AltPayNet and selects bank transfer when the channel is off", async () => {
		profile.paymentsModuleEnabled = false
		await openBuyDialog()

		expect(screen.queryByRole("radio", { name: /AltPayNet/ })).not.toBeInTheDocument()
		expect(screen.getByRole("radio", { name: /Bank transfer to Quanby/ })).toHaveAttribute(
			"aria-checked",
			"true"
		)
	})

	it("starts a bank-transfer purchase without the Billeroo auto-checkout", async () => {
		createExternalMutate.mockImplementation(
			(_amount: number, opts: { onSuccess: (r: { paymentIntentId: string }) => void }) => {
				externalStatus = awaitingProofStatus()
				opts.onSuccess({ paymentIntentId: "pi-ext" })
			}
		)
		await openBuyDialog()

		await userEvent.click(screen.getByRole("radio", { name: /Bank transfer to Quanby/ }))
		expect(screen.getByText(/Confirming shows Quanby's Landbank account/)).toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: /Confirm purchase · ₱1,000/ }))

		expect(createExternalMutate).toHaveBeenCalledWith(1_000, expect.any(Object))
		expect(await screen.findByText("6272-1130-23")).toBeInTheDocument()
		expect(screen.getByLabelText("Reference number")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit proof of payment" })).toBeInTheDocument()
		expect(autoCheckout).not.toHaveBeenCalledWith(true)
	})
})
