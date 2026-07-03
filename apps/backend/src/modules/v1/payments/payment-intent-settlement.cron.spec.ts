const runSettlementCycle = jest.fn()

jest.mock("./payments.service", () => ({
	PaymentsService: jest.fn().mockImplementation(() => ({
		runSettlementCycle,
	})),
}))

import { PaymentIntentSettlementCron } from "./payment-intent-settlement.cron"

describe("PaymentIntentSettlementCron", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("runs settlement cycle on schedule", async () => {
		runSettlementCycle.mockResolvedValue({ backfilled: 2, settled: 5 })

		const cron = new PaymentIntentSettlementCron({ runSettlementCycle } as never)
		await cron.settleDueIntents()

		expect(runSettlementCycle).toHaveBeenCalledTimes(1)
	})

	it("swallows errors from settlement cycle", async () => {
		runSettlementCycle.mockRejectedValue(new Error("db down"))

		const cron = new PaymentIntentSettlementCron({ runSettlementCycle } as never)
		await expect(cron.settleDueIntents()).resolves.toBeUndefined()
	})
})
