import { PaymentRefundSyncCron } from "./payment-refund-sync.cron"

const syncPendingRefundAttempts = jest.fn()
const reconcileExternalTlpeRefunds = jest.fn()
const withLock = jest.fn(async (_name: string, _ttl: number, fn: () => Promise<unknown>) => fn())

jest.mock("./payment-refund.service", () => ({
	PaymentRefundService: jest.fn().mockImplementation(() => ({
		syncPendingRefundAttempts,
		reconcileExternalTlpeRefunds,
	})),
}))

describe("PaymentRefundSyncCron", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		withLock.mockImplementation(async (_name, _ttl, fn) => fn())
	})

	it("runs pending refund sync on schedule", async () => {
		syncPendingRefundAttempts.mockResolvedValue(2)
		reconcileExternalTlpeRefunds.mockResolvedValue(1)
		const cron = new PaymentRefundSyncCron(
			{
				syncPendingRefundAttempts,
				reconcileExternalTlpeRefunds,
			} as never,
			{ withLock } as never
		)
		await cron.syncPendingRefunds()
		expect(withLock).toHaveBeenCalledWith(
			"cron:payment-refund-sync",
			55 * 60_000,
			expect.any(Function)
		)
		expect(syncPendingRefundAttempts).toHaveBeenCalledTimes(1)
		expect(reconcileExternalTlpeRefunds).toHaveBeenCalledTimes(1)
	})
})
