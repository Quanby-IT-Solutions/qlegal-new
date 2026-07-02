const syncPendingRefundAttempts = jest.fn()
const reconcileExternalTlpeRefunds = jest.fn()

jest.mock("./payment-refund.service", () => ({
	PaymentRefundService: jest.fn().mockImplementation(() => ({
		syncPendingRefundAttempts,
		reconcileExternalTlpeRefunds,
	})),
}))

import { PaymentRefundSyncCron } from "./payment-refund-sync.cron"

describe("PaymentRefundSyncCron", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("runs pending refund sync on schedule", async () => {
		syncPendingRefundAttempts.mockResolvedValue(2)
		reconcileExternalTlpeRefunds.mockResolvedValue(1)
		const cron = new PaymentRefundSyncCron({
			syncPendingRefundAttempts,
			reconcileExternalTlpeRefunds,
		} as never)
		await cron.syncPendingRefunds()
		expect(syncPendingRefundAttempts).toHaveBeenCalledTimes(1)
		expect(reconcileExternalTlpeRefunds).toHaveBeenCalledTimes(1)
	})
})
