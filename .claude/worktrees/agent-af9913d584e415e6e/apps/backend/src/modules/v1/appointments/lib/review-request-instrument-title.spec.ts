import { db } from "@/common/database/database.client"

import { loadReviewRequestTitleForAppointment } from "./review-request-instrument-title"

jest.mock("@repo/db/schema", () => ({
	documentReviewRequests: {
		title: "title",
		approvedAppointmentId: "approvedAppointmentId",
		quoteAppointmentId: "quoteAppointmentId",
		updatedAt: "updatedAt",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

function mockTitleRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const where = jest.fn().mockReturnValue({ orderBy })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
}

describe("loadReviewRequestTitleForAppointment", () => {
	beforeEach(() => {
		;(db.select as jest.Mock).mockReset()
	})

	it("returns null when no review request is linked", async () => {
		mockTitleRows([])
		await expect(loadReviewRequestTitleForAppointment("apt-1")).resolves.toBeNull()
	})

	it("returns a trimmed non-empty title", async () => {
		mockTitleRows([{ title: "  Deed of Sale  " }])
		await expect(loadReviewRequestTitleForAppointment("apt-1")).resolves.toBe("Deed of Sale")
	})

	it("returns null for blank titles", async () => {
		mockTitleRows([{ title: "   " }])
		await expect(loadReviewRequestTitleForAppointment("apt-1")).resolves.toBeNull()
	})

	it("returns null when title is null", async () => {
		mockTitleRows([{ title: null }])
		await expect(loadReviewRequestTitleForAppointment("apt-1")).resolves.toBeNull()
	})
})
