import { documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	cancelMeetingReviewRequestsForAppointment,
	healCancelledMeetingReviews,
} from "./cancel-meeting-review-requests"

jest.mock("@/common/database/database.client", () => ({
	db: { update: jest.fn(), select: jest.fn() },
}))

const mockDb = db as unknown as { update: jest.Mock; select: jest.Mock }

function mockUpdate(rows: { id: string; clientUserId: string; enpUserId: string | null }[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ returning })
	const set = jest.fn().mockReturnValue({ where })
	mockDb.update.mockReturnValueOnce({ set })
	return { set, where, returning }
}

describe("cancelMeetingReviewRequestsForAppointment", () => {
	beforeEach(() => jest.clearAllMocks())

	it("marks approved meeting-path reviews cancelled for the booking", async () => {
		const upd = mockUpdate([
			{ id: "review-1", clientUserId: "client-1", enpUserId: "enp-1" },
		])
		const now = new Date("2026-11-09T06:00:00Z")
		await expect(
			cancelMeetingReviewRequestsForAppointment("apt-1", {
				reason: " Client conflict ",
				now,
			})
		).resolves.toEqual([{ id: "review-1", clientUserId: "client-1", enpUserId: "enp-1" }])
		expect(mockDb.update).toHaveBeenCalledWith(documentReviewRequests)
		expect(upd.set).toHaveBeenCalledWith({
			status: "cancelled",
			declineReason: "Client conflict",
			respondedAt: now,
			updatedAt: now,
		})
		expect(upd.where).toHaveBeenCalled()
	})

	it("accepts multiple appointment ids (parent + children)", async () => {
		const upd = mockUpdate([
			{ id: "review-2", clientUserId: "client-1", enpUserId: "enp-1" },
		])
		await cancelMeetingReviewRequestsForAppointment(["apt-parent", "apt-child"], {
			reason: "Cancelled",
		})
		expect(upd.set).toHaveBeenCalledWith(
			expect.objectContaining({ status: "cancelled", declineReason: "Cancelled" })
		)
	})

	it("does nothing without appointment ids", async () => {
		await expect(cancelMeetingReviewRequestsForAppointment([])).resolves.toEqual([])
		expect(mockDb.update).not.toHaveBeenCalled()
	})
})

describe("healCancelledMeetingReviews", () => {
	beforeEach(() => jest.clearAllMocks())

	it("cancels approved meeting reviews linked to cancelled appointments", async () => {
		const limit = jest.fn().mockResolvedValue([
			{ id: "review-orphan", clientUserId: "client-1", enpUserId: "enp-1" },
		])
		const whereSelect = jest.fn().mockReturnValue({ limit })
		const innerJoin = jest.fn().mockReturnValue({ where: whereSelect })
		const from = jest.fn().mockReturnValue({ innerJoin })
		mockDb.select.mockReturnValueOnce({ from })

		const upd = mockUpdate([
			{ id: "review-orphan", clientUserId: "client-1", enpUserId: "enp-1" },
		])
		const now = new Date("2026-11-09T07:00:00Z")
		await expect(healCancelledMeetingReviews({ now })).resolves.toEqual([
			{ id: "review-orphan", clientUserId: "client-1", enpUserId: "enp-1" },
		])
		expect(mockDb.select).toHaveBeenCalled()
		expect(upd.set).toHaveBeenCalledWith({
			status: "cancelled",
			declineReason: "Linked appointment was cancelled",
			respondedAt: now,
			updatedAt: now,
		})
		expect(mockDb.update).toHaveBeenCalledWith(documentReviewRequests)
	})

	it("returns empty when no orphans", async () => {
		const limit = jest.fn().mockResolvedValue([])
		const whereSelect = jest.fn().mockReturnValue({ limit })
		const innerJoin = jest.fn().mockReturnValue({ where: whereSelect })
		const from = jest.fn().mockReturnValue({ innerJoin })
		mockDb.select.mockReturnValueOnce({ from })

		await expect(healCancelledMeetingReviews()).resolves.toEqual([])
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("scopes heal to specific review ids without a global limit scan", async () => {
		const whereSelect = jest
			.fn()
			.mockResolvedValue([{ id: "review-a", clientUserId: "c1", enpUserId: "e1" }])
		const innerJoin = jest.fn().mockReturnValue({ where: whereSelect })
		const from = jest.fn().mockReturnValue({ innerJoin })
		mockDb.select.mockReturnValueOnce({ from })
		mockUpdate([{ id: "review-a", clientUserId: "c1", enpUserId: "e1" }])

		await expect(
			healCancelledMeetingReviews({ reviewIds: ["review-a", "review-b"] })
		).resolves.toEqual([{ id: "review-a", clientUserId: "c1", enpUserId: "e1" }])
		expect(whereSelect).toHaveBeenCalled()
		expect(mockDb.update).toHaveBeenCalledWith(documentReviewRequests)
	})
})
