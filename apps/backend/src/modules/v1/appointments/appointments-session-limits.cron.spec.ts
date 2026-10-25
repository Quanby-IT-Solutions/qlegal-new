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

import { AppointmentsSessionLimitsCron } from "./appointments-session-limits.cron"

const listRenSessionsReadyToEndAfterEnpLeft = jest.fn()
const endRenSessionAfterNotaryLeft = jest.fn()
const withLock = jest.fn(async (_name: string, _ttl: number, fn: () => Promise<unknown>) => fn())

describe("AppointmentsSessionLimitsCron notarized REN auto-end", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		withLock.mockImplementation(async (_name, _ttl, fn) => fn())
		listRenSessionsReadyToEndAfterEnpLeft.mockResolvedValue(["apt-1"])
		endRenSessionAfterNotaryLeft.mockResolvedValue(undefined)
	})

	it("ends listed sessions under its own lock", async () => {
		const cron = new AppointmentsSessionLimitsCron(
			{ withLock } as never,
			{
				listRenSessionsReadyToEndAfterEnpLeft,
				endRenSessionAfterNotaryLeft,
			} as never
		)

		await cron.endNotarizedRenAfterEnpLeft()

		expect(withLock).toHaveBeenCalledWith(
			"cron:ren-notarized-enp-left",
			25_000,
			expect.any(Function)
		)
		expect(listRenSessionsReadyToEndAfterEnpLeft).toHaveBeenCalledTimes(1)
		expect(endRenSessionAfterNotaryLeft).toHaveBeenCalledWith("apt-1")
	})

	it("does not end sessions when another worker holds the lock", async () => {
		withLock.mockResolvedValue(undefined)
		const cron = new AppointmentsSessionLimitsCron(
			{ withLock } as never,
			{
				listRenSessionsReadyToEndAfterEnpLeft,
				endRenSessionAfterNotaryLeft,
			} as never
		)

		await cron.endNotarizedRenAfterEnpLeft()

		expect(endRenSessionAfterNotaryLeft).not.toHaveBeenCalled()
	})
})
