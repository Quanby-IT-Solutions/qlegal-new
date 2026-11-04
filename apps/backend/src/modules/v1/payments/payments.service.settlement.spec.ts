import { db } from "@/common/database/database.client"

import { PaymentsService } from "./payments.service"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options: { message?: string } = {}
		) {
			super(options.message)
		}
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {
		PAYMENT_SETTLEMENT_DAYS: 3,
		PAYMENT_SETTLEMENT_USE_BUSINESS_DAYS: "false",
	},
}))

jest.mock("./lib/payment-settlement", () => ({
	buildPaymentCaptureUpdate: jest.fn(),
	settlementFieldsForApi: jest.fn(),
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy(
		{},
		{
			get: (_target, property) => String(property),
		}
	)
	return { paymentIntents: table }
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		update: jest.fn(),
	},
}))

const mockDb = db as unknown as { update: jest.Mock }

function mockUpdateReturning(rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ returning })
	const set = jest.fn().mockReturnValue({ where })
	mockDb.update.mockReturnValueOnce({ set })
	return { set, where, returning }
}

describe("PaymentsService.runSettlementCycle", () => {
	let service: PaymentsService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new PaymentsService()
	})

	it("backfills legacy intents then marks due intents as settled", async () => {
		mockUpdateReturning([{ id: "legacy-1" }, { id: "legacy-2" }])
		mockUpdateReturning([{ id: "due-1" }])

		const result = await service.runSettlementCycle()

		expect(result).toEqual({ backfilled: 2, settled: 1 })
		expect(mockDb.update).toHaveBeenCalledTimes(2)
	})

	it("settles pending TLPE payments after the T+3 due date (hourly cron)", async () => {
		jest.useFakeTimers()
		jest.setSystemTime(new Date("2026-06-04T12:00:00.000Z"))

		mockUpdateReturning([])
		mockUpdateReturning([{ id: "pi_tlpe_1" }])

		const result = await service.runSettlementCycle()

		expect(result).toEqual({ backfilled: 0, settled: 1 })
		expect(mockDb.update).toHaveBeenCalledTimes(2)

		const settleUpdate = mockDb.update.mock.results[1]?.value as { set: jest.Mock }
		expect(settleUpdate.set).toHaveBeenCalledWith(
			expect.objectContaining({
				settlementStatus: "settled",
				settledAt: new Date("2026-06-04T12:00:00.000Z"),
			})
		)

		jest.useRealTimers()
	})
})

describe("PaymentsService.expireStalePendingIntents", () => {
	let service: PaymentsService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new PaymentsService()
	})

	it("skips Quanby bank transfers (provider=external) in both reaper updates", async () => {
		const { readFileSync } = await import("node:fs")
		const { join } = await import("node:path")
		const src = readFileSync(join(__dirname, "payments.service.ts"), "utf8")
		const fn = src.slice(
			src.indexOf("async expireStalePendingIntents"),
			src.indexOf("async runSettlementCycle")
		)
		expect(fn).toContain('ne(paymentIntents.provider, "external")')
		expect(fn.match(/ne\(paymentIntents\.provider, "external"\)/g)?.length).toBe(2)
	})

	it("sums cancelled pending and abandoned processing checkouts", async () => {
		mockUpdateReturning([{ id: "pi-tlpe-stale" }])
		mockUpdateReturning([{ id: "pi-tlpe-processing" }])

		await expect(service.expireStalePendingIntents(24 * 60)).resolves.toBe(2)
		expect(mockDb.update).toHaveBeenCalledTimes(2)
	})

	it("returns zero when nothing is stale", async () => {
		mockUpdateReturning([])
		mockUpdateReturning([])
		await expect(service.expireStalePendingIntents(60)).resolves.toBe(0)
	})
})
