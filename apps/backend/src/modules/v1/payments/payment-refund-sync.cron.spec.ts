const syncPendingRefundAttempts = jest.fn()

jest.mock("./payment-refund.service", () => ({
	PaymentRefundService: jest.fn().mockImplementation(() => ({
		syncPendingRefundAttempts,
	})),
}))

import { PaymentRefundSyncCron } from "./payment-refund-sync.cron"

describe("PaymentRefundSyncCron", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("runs pending refund sync on schedule", async () => {
		syncPendingRefundAttempts.mockResolvedValue(2)
		const cron = new PaymentRefundSyncCron({ syncPendingRefundAttempts } as never)
		await cron.syncPendingRefunds()
		expect(syncPendingRefundAttempts).toHaveBeenCalledTimes(1)
	})
})
