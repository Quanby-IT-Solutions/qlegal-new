import { QuoteExpiryCron } from "./quote-expiry.cron"

const expireUnpaidQuotes = jest.fn()
const withLock = jest.fn(async (_name: string, _ttl: number, fn: () => Promise<unknown>) => fn())

describe("QuoteExpiryCron", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		withLock.mockImplementation(async (_name, _ttl, fn) => fn())
	})

	it("expires unpaid quotes under a distributed lock", async () => {
		expireUnpaidQuotes.mockResolvedValue(2)
		const cron = new QuoteExpiryCron({ expireUnpaidQuotes } as never, { withLock } as never)

		await cron.sweep()

		expect(withLock).toHaveBeenCalledWith("cron:quote-expiry", 55_000, expect.any(Function))
		expect(expireUnpaidQuotes).toHaveBeenCalledTimes(1)
	})

	it("does not run when another worker holds the lock", async () => {
		withLock.mockResolvedValue(undefined)
		const cron = new QuoteExpiryCron({ expireUnpaidQuotes } as never, { withLock } as never)

		await cron.sweep()

		expect(expireUnpaidQuotes).not.toHaveBeenCalled()
	})
})
