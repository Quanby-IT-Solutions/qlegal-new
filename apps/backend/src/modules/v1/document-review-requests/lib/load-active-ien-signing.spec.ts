import { db } from "@/common/database/database.client"

import { loadActiveIenSigningByReviewId } from "./load-active-ien-signing"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

const mockDb = db as unknown as { select: jest.Mock }

function mockProjects(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where }
}

type ReviewRow = Parameters<typeof loadActiveIenSigningByReviewId>[0][number]

function reviewRow(overrides: Partial<ReviewRow> = {}): ReviewRow {
	return {
		id: "review-1",
		status: "approved",
		approvedPath: "quicksign",
		activeQuicksignProjectId: "qs-1",
		...overrides,
	}
}

describe("loadActiveIenSigningByReviewId", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("exposes the active document sign session once principal links were sent", async () => {
		mockProjects([
			{
				id: "qs-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-1",
				principalSigningInviteSentAt: new Date("2026-10-10T01:00:00.000Z"),
				status: "pending_signatures",
			},
		])

		const result = await loadActiveIenSigningByReviewId([reviewRow()])

		expect(result.get("review-1")).toEqual({
			appointmentId: "apt-1",
			documentFileId: "file-1",
			linksSentAt: "2026-10-10T01:00:00.000Z",
		})
	})

	it("stays empty before the ENP sends signing links", async () => {
		mockProjects([
			{
				id: "qs-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-1",
				principalSigningInviteSentAt: null,
				status: "pending_signatures",
			},
		])

		const result = await loadActiveIenSigningByReviewId([reviewRow()])

		expect(result.has("review-1")).toBe(false)
	})

	it("stays empty once the active document is completed", async () => {
		mockProjects([
			{
				id: "qs-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-1",
				principalSigningInviteSentAt: new Date("2026-10-10T01:00:00.000Z"),
				status: "completed",
			},
		])

		const result = await loadActiveIenSigningByReviewId([reviewRow()])

		expect(result.has("review-1")).toBe(false)
	})

	it("skips the query for reviews that are not on the IEN QuickSign path", async () => {
		const result = await loadActiveIenSigningByReviewId([
			reviewRow({ approvedPath: "meeting" }),
			reviewRow({ id: "review-2", status: "quote_sent" }),
		])

		expect(result.size).toBe(0)
		expect(mockDb.select).not.toHaveBeenCalled()
	})
})
