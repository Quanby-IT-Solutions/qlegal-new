import { db } from "@/common/database/database.client"

import { isReviewManagedAppointment } from "./is-review-managed-appointment"

jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))

const mockDb = db as unknown as { select: jest.Mock }

function mockReviewRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, limit }
}

describe("isReviewManagedAppointment", () => {
	beforeEach(() => mockDb.select.mockReset())

	it("is true when a review with participants points at the appointment", async () => {
		const chain = mockReviewRows([{ id: "review-1" }])

		await expect(isReviewManagedAppointment("apt-1")).resolves.toBe(true)
		expect(chain.where).toHaveBeenCalledTimes(1)
		expect(chain.limit).toHaveBeenCalledWith(1)
	})

	it("is false when no review with participants points at the appointment", async () => {
		mockReviewRows([])

		await expect(isReviewManagedAppointment("apt-1")).resolves.toBe(false)
	})
})
