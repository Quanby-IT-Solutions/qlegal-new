import { qlegalSessionFallback } from "@/common/session/qlegal-session.types"

import { CtcPaymentService } from "./ctc-payment.service"

jest.mock("@/config/env.config", () => ({
	env: { CTC_FEE_PHP: 100 },
}))

jest.mock("@/services/tlpe/tlpe.client", () => ({
	tlpeConfigured: jest.fn(() => false),
	tlpeDevTestSimulateEnabled: jest.fn(() => false),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
	},
}))

type MockDb = {
	select: jest.Mock
	update: jest.Mock
}

function selectRows(rows: readonly unknown[]) {
	const limit = jest.fn(async () => rows)
	const orderBy = jest.fn(() => ({ limit }))
	return {
		from: jest.fn(() => ({
			where: jest.fn(() => ({ limit, orderBy })),
		})),
	}
}

const quotedRequest = {
	id: "ctc-1",
	appointmentId: "appointment-1",
	requesterUserId: "client-1",
	requesterName: "Client One",
	enpUserId: "enp-1",
	certifiedTrueCopy: true,
	requesterPaymentMethod: "online",
	outcome: "pending",
	quotedFeePhp: 250,
	quoteSentAt: new Date("2026-09-21T00:00:00.000Z"),
}

const succeededWalletIntent = {
	id: "payment-1",
	status: "succeeded",
	provider: "wallet",
	metadata: {},
	settlementStatus: null,
	settlementDueAt: null,
	settledAt: null,
}

describe("CtcPaymentService wallet payment", () => {
	const tlpe = { isConfigured: jest.fn(() => false) }
	const events = { emitToUser: jest.fn() }
	const wallet = {
		loadAvailableBalancePhp: jest.fn(async () => 750),
		debitForCtcFee: jest.fn(async () => ({
			paymentIntentId: "payment-1",
			availableBalancePhp: 750,
		})),
	}
	const ctx = qlegalSessionFallback({
		userId: "client-1",
		activeContext: "personal",
		activeSubOrgId: "personal-workspace-1",
	})
	let mockDb: MockDb
	let service: CtcPaymentService

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb = require("@/common/database/database.client").db as MockDb
		mockDb.update.mockReturnValue({
			set: jest.fn(() => ({ where: jest.fn(async () => []) })),
		})
		service = new CtcPaymentService(tlpe as never, events as never, wallet as never)
	})

	it("reports a legacy request as quote-pending with no invented fee", async () => {
		mockDb.select
			.mockReturnValueOnce(
				selectRows([{ ...quotedRequest, quotedFeePhp: null, quoteSentAt: null }])
			)
			.mockReturnValueOnce(selectRows([]))
			.mockReturnValueOnce(selectRows([]))

		await expect(service.getPaymentStatus(ctx, "ctc-1")).resolves.toMatchObject({
			quotePending: true,
			quotedFeePhp: null,
			totalFeePhp: 0,
			walletBalancePhp: 750,
			paid: false,
		})
	})

	it("debits once and returns the existing succeeded intent on retry", async () => {
		mockDb.select
			.mockReturnValueOnce(selectRows([quotedRequest]))
			.mockReturnValueOnce(selectRows([]))
			.mockReturnValueOnce(selectRows([succeededWalletIntent]))

		await expect(service.payFromWallet(ctx, "ctc-1")).resolves.toMatchObject({
			paymentIntentId: "payment-1",
			status: "succeeded",
			availableBalancePhp: 750,
		})

		mockDb.select
			.mockReturnValueOnce(selectRows([quotedRequest]))
			.mockReturnValueOnce(selectRows([succeededWalletIntent]))

		await expect(service.payFromWallet(ctx, "ctc-1")).resolves.toMatchObject({
			paymentIntentId: "payment-1",
			status: "succeeded",
		})
		expect(wallet.debitForCtcFee).toHaveBeenCalledTimes(1)
	})

	it("refuses an unquoted request without debiting", async () => {
		mockDb.select.mockReturnValueOnce(
			selectRows([{ ...quotedRequest, quotedFeePhp: null, quoteSentAt: null }])
		)

		await expect(service.payFromWallet(ctx, "ctc-1")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
		expect(wallet.debitForCtcFee).not.toHaveBeenCalled()
	})

	it("refuses a different owner and a refused request without debiting", async () => {
		mockDb.select.mockReturnValueOnce(
			selectRows([{ ...quotedRequest, requesterUserId: "client-2" }])
		)
		await expect(service.payFromWallet(ctx, "ctc-1")).rejects.toMatchObject({
			code: "FORBIDDEN",
		})

		mockDb.select.mockReturnValueOnce(selectRows([{ ...quotedRequest, outcome: "refused" }]))
		await expect(service.payFromWallet(ctx, "ctc-1")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
		expect(wallet.debitForCtcFee).not.toHaveBeenCalled()
	})
})
