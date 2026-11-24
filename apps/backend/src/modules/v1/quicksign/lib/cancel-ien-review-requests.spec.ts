import { documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { cancelIenReviewRequestsForProjects } from "./cancel-ien-review-requests"

jest.mock("@/common/database/database.client", () => ({
	db: { update: jest.fn(), select: jest.fn() },
}))

const mockDb = db as unknown as { update: jest.Mock; select: jest.Mock }

function mockUpdate(rows: { id: string }[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ returning })
	const set = jest.fn().mockReturnValue({ where })
	mockDb.update.mockReturnValueOnce({ set })
	const subWhere = jest.fn().mockReturnValue({})
	mockDb.select.mockReturnValue({ from: jest.fn().mockReturnValue({ where: subWhere }) })
	return { set, where, returning }
}

describe("cancelIenReviewRequestsForProjects", () => {
	beforeEach(() => jest.clearAllMocks())

	it("marks the approved IEN review cancelled and clears its active project (840e… regression)", async () => {
		const upd = mockUpdate([{ id: "review-1" }])
		const now = new Date("2026-11-06T04:00:00Z")
		await expect(
			cancelIenReviewRequestsForProjects(["840e4af6-9752-4869-83b1-293197c3000c"], {
				reason: " Client left ",
				now,
			})
		).resolves.toEqual(["review-1"])
		expect(mockDb.update).toHaveBeenCalledWith(documentReviewRequests)
		expect(upd.set).toHaveBeenCalledWith({
			status: "cancelled",
			activeQuicksignProjectId: null,
			declineReason: "Client left",
			updatedAt: now,
		})
		expect(upd.where).toHaveBeenCalled()
	})

	it("also matches by booking when no project was created yet", async () => {
		const upd = mockUpdate([{ id: "review-2" }])
		await cancelIenReviewRequestsForProjects([], { appointmentId: "apt-1" })
		expect(upd.set).toHaveBeenCalledWith(
			expect.objectContaining({ status: "cancelled", activeQuicksignProjectId: null })
		)
	})

	it("does nothing without projects or booking", async () => {
		await expect(cancelIenReviewRequestsForProjects([])).resolves.toEqual([])
		expect(mockDb.update).not.toHaveBeenCalled()
	})
})
