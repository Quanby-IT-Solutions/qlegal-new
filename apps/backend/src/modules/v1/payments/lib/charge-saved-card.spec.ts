jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? code)
			this.code = code
		}
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

import { ORPCError } from "@orpc/server"

import { db } from "@/common/database/database.client"

import { cancelScheduleIfPresent, requireActiveSavedCard } from "./charge-saved-card"

function mockSelectResult(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValue({ from })
	return { from, where, limit }
}

describe("requireActiveSavedCard", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("rejects cards owned by another user", async () => {
		mockSelectResult([])
		await expect(requireActiveSavedCard("user-a", "card-1")).rejects.toMatchObject({
			code: "NOT_FOUND",
		})
	})

	it("rejects non-active cards", async () => {
		mockSelectResult([
			{
				id: "card-1",
				userId: "user-a",
				tlpeReference: "ref-1",
				maskedPan: "4111****1111",
				brandLabel: "Card",
				status: "pending",
			},
		])
		await expect(requireActiveSavedCard("user-a", "card-1")).rejects.toBeInstanceOf(ORPCError)
		await expect(requireActiveSavedCard("user-a", "card-1")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
	})

	it("returns active card with registration reference", async () => {
		mockSelectResult([
			{
				id: "card-1",
				userId: "user-a",
				tlpeReference: "ref-1",
				maskedPan: "4111****1111",
				brandLabel: "Visa",
				status: "active",
			},
		])
		await expect(requireActiveSavedCard("user-a", "card-1")).resolves.toEqual({
			id: "card-1",
			tlpeReference: "ref-1",
			maskedPan: "4111****1111",
			brandLabel: "Visa",
		})
	})
})

describe("cancelScheduleIfPresent", () => {
	it("calls TLPE cancel when schedule reference is present", async () => {
		const cancelSchedulePayment = jest.fn().mockResolvedValue(undefined)
		await cancelScheduleIfPresent({ cancelSchedulePayment } as never, "sched-ref-1")
		expect(cancelSchedulePayment).toHaveBeenCalledWith("sched-ref-1")
	})

	it("skips cancel when schedule reference is empty", async () => {
		const cancelSchedulePayment = jest.fn()
		await cancelScheduleIfPresent({ cancelSchedulePayment } as never, "  ")
		expect(cancelSchedulePayment).not.toHaveBeenCalled()
	})
})
