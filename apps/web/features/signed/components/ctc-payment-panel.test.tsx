import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { CtcPaymentStatus } from "@repo/contracts"

import { CtcPaymentPanel } from "./ctc-payment-panel"

const mocks = vi.hoisted(() => ({
	mutateAsync: vi.fn(async () => undefined),
	status: undefined as CtcPaymentStatus | undefined,
}))

vi.mock("@/features/signed/api/signed.hooks", () => ({
	useCtcPaymentStatusQuery: () => ({
		data: mocks.status,
		isLoading: false,
		isError: false,
	}),
	usePayCtcFromWalletMutation: () => ({
		mutateAsync: mocks.mutateAsync,
		isPending: false,
	}),
}))

const breakdown = {
	notarialFeePhp: 250,
	qreditsConsumed: 0,
	qreditsFeePhp: 0,
	convenienceFeePhp: 0,
	processingFeePhp: 0,
	vatPhp: 0,
	totalPhp: 250,
}

function status(overrides: Partial<CtcPaymentStatus> = {}): CtcPaymentStatus {
	return {
		requestId: "ctc-1",
		required: true,
		quotePending: false,
		quotedFeePhp: 250,
		totalFeePhp: 250,
		walletBalancePhp: 500,
		breakdown,
		paid: false,
		paymentIntentId: null,
		status: null,
		qrCode: null,
		checkoutUrl: null,
		paymentProvider: "wallet",
		...overrides,
	}
}

function renderPanel() {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	return render(
		<QueryClientProvider client={queryClient}>
			<CtcPaymentPanel requestId="ctc-1" />
		</QueryClientProvider>
	)
}

describe("CtcPaymentPanel", () => {
	beforeEach(() => {
		mocks.mutateAsync.mockClear()
	})

	it("shows an honest awaiting-quote state", () => {
		mocks.status = status({
			quotePending: true,
			quotedFeePhp: null,
			totalFeePhp: 0,
			breakdown: { ...breakdown, notarialFeePhp: 0, totalPhp: 0 },
		})
		renderPanel()

		expect(screen.getByText(/has not sent a fee quote yet/i)).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /pay/i })).not.toBeInTheDocument()
	})

	it("blocks wallet payment when the balance is insufficient", () => {
		mocks.status = status({ walletBalancePhp: 100 })
		renderPanel()

		expect(screen.getByRole("alert")).toHaveTextContent("Insufficient wallet balance")
		expect(screen.getByRole("button", { name: "Pay ₱250 from wallet" })).toBeDisabled()
	})

	it("submits the wallet payment when the balance covers the quote", async () => {
		mocks.status = status({ walletBalancePhp: 500 })
		const user = userEvent.setup()
		renderPanel()

		await user.click(screen.getByRole("button", { name: "Pay ₱250 from wallet" }))
		expect(mocks.mutateAsync).toHaveBeenCalledTimes(1)
	})
})
