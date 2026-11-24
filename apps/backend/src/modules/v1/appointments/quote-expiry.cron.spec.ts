import { QuoteExpiryCron } from "./quote-expiry.cron"

// The cron imports AppointmentsService only for DI typing, but that pulls the
// whole service graph down to env.config, which fail-fast-validates real env
// vars jest does not have. Stub the config module so the import chain loads.
// Same reason: the service graph opens a real connection pool at import time.
jest.mock("@/common/database/database.client", () => ({
	db: {},
	dbPool: { on: jest.fn(), totalCount: 0, idleCount: 0, waitingCount: 0 },
}))
jest.mock("@/config/env.config", () => ({
	env: new Proxy(
		{ NODE_ENV: "test" },
		{ get: (target, key) => (key in target ? target[key as keyof typeof target] : undefined) }
	),
	publicAppUrl: () => "http://localhost:3000",
}))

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
