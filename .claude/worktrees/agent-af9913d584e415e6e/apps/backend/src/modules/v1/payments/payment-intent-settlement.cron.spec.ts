import { PaymentIntentSettlementCron } from "./payment-intent-settlement.cron"

const runSettlementCycle = jest.fn()
const withLock = jest.fn(async (_name: string, _ttl: number, fn: () => Promise<unknown>) => fn())

jest.mock("./payments.service", () => ({
	PaymentsService: jest.fn().mockImplementation(() => ({
		runSettlementCycle,
	})),
}))

describe("PaymentIntentSettlementCron", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		withLock.mockImplementation(async (_name, _ttl, fn) => fn())
	})

	it("runs settlement cycle on schedule", async () => {
		runSettlementCycle.mockResolvedValue({ backfilled: 2, settled: 5 })

		const cron = new PaymentIntentSettlementCron(
			{ runSettlementCycle } as never,
			{ withLock } as never
		)
		await cron.settleDueIntents()

		expect(withLock).toHaveBeenCalledWith(
			"cron:payment-intent-settlement",
			55 * 60_000,
			expect.any(Function)
		)
		expect(runSettlementCycle).toHaveBeenCalledTimes(1)
	})

	it("swallows errors from settlement cycle", async () => {
		runSettlementCycle.mockRejectedValue(new Error("db down"))

		const cron = new PaymentIntentSettlementCron(
			{ runSettlementCycle } as never,
			{ withLock } as never
		)
		await expect(cron.settleDueIntents()).resolves.toBeUndefined()
	})

	it("skips work when the lock is held elsewhere", async () => {
		withLock.mockResolvedValue(undefined)

		const cron = new PaymentIntentSettlementCron(
			{ runSettlementCycle } as never,
			{ withLock } as never
		)
		await cron.settleDueIntents()

		expect(runSettlementCycle).not.toHaveBeenCalled()
	})
})
