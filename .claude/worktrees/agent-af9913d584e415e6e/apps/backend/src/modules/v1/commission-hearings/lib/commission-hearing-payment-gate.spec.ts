import { assertHearingPaymentSettled } from "./commission-hearing-payment-gate"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

jest.mock("@repo/db/schema", () => ({
	paymentIntents: {
		id: "paymentIntents.id",
		hearingRoomId: "paymentIntents.hearingRoomId",
		purpose: "paymentIntents.purpose",
		status: "paymentIntents.status",
	},
}))

jest.mock("drizzle-orm", () => ({
	and: (...args: unknown[]) => ({ and: args }),
	eq: (a: unknown, b: unknown) => ({ eq: [a, b] }),
}))

describe("assertHearingPaymentSettled", () => {
	const select = jest.fn()
	const db = { select } as unknown as Parameters<typeof assertHearingPaymentSettled>[0]

	beforeEach(() => {
		jest.clearAllMocks()
	})

	function mockSelectLimit(rows: unknown[]) {
		const limit = jest.fn().mockResolvedValue(rows)
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		select.mockReturnValue({ from })
		return { from, where, limit }
	}

	it("resolves when a succeeded commission_hearing payment exists", async () => {
		mockSelectLimit([{ id: "pi-1" }])

		await expect(assertHearingPaymentSettled(db, "room-1")).resolves.toBeUndefined()
		expect(select).toHaveBeenCalled()
	})

	it("throws FORBIDDEN when no succeeded hearing payment exists", async () => {
		mockSelectLimit([])

		await expect(assertHearingPaymentSettled(db, "room-1")).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Pay the ₱50 hearing fee before joining",
		})
	})
})
