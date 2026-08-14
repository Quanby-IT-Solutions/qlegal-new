import { HypervergeKycReconcileCron } from "./hyperverge-kyc-reconcile.cron"

const reconcileStuckTransactions = jest.fn()
const withLock = jest.fn(async (_name: string, _ttl: number, fn: () => Promise<unknown>) => fn())

jest.mock("./hyperverge-kyc-reconcile.service", () => ({
	HypervergeKycReconcileService: jest.fn().mockImplementation(() => ({
		reconcileStuckTransactions,
	})),
}))

describe("HypervergeKycReconcileCron", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		withLock.mockImplementation(async (_name, _ttl, fn) => fn())
	})

	it("runs KYC reconcile on schedule under a distributed lock", async () => {
		reconcileStuckTransactions.mockResolvedValue({ scanned: 1, applied: 1, skipped: 0, failed: 0 })
		const cron = new HypervergeKycReconcileCron(
			{ reconcileStuckTransactions } as never,
			{ withLock } as never
		)
		await cron.syncStuckKyc()
		expect(withLock).toHaveBeenCalledWith(
			"cron:hyperverge-kyc-reconcile",
			4 * 60_000,
			expect.any(Function)
		)
		expect(reconcileStuckTransactions).toHaveBeenCalledTimes(1)
	})
})
