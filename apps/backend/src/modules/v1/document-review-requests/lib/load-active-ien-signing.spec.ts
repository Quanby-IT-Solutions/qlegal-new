import { db } from "@/common/database/database.client"

import { loadActiveIenSigningByReviewId } from "./load-active-ien-signing"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

const mockDb = db as unknown as { select: jest.Mock }

/** First query: review files inner-joined to their quicksign projects, in document order. */
function mockLinkedProjects(rows: unknown[]) {
	const orderBy = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ orderBy })
	const innerJoin = jest.fn().mockReturnValue({ where })
	const from = jest.fn().mockReturnValue({ innerJoin })
	mockDb.select.mockReturnValueOnce({ from })
}

/** Second query: activeQuicksignProjectId fallback for reviews without file-linked projects. */
function mockFallbackProjects(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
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
		mockLinkedProjects([
			{
				reviewRequestId: "review-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-1",
				principalSigningInviteSentAt: new Date("2026-10-10T01:00:00.000Z"),
				status: "pending_signatures",
				signingMode: "live",
			},
		])

		const result = await loadActiveIenSigningByReviewId([reviewRow()])

		expect(result.get("review-1")).toEqual({
			appointmentId: "apt-1",
			documentFileId: "file-1",
			linksSentAt: "2026-10-10T01:00:00.000Z",
		})
	})

	it("moves to the next document once an earlier one completes (multi-document review)", async () => {
		mockLinkedProjects([
			{
				reviewRequestId: "review-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-1",
				principalSigningInviteSentAt: new Date("2026-10-10T01:00:00.000Z"),
				status: "completed",
				signingMode: "live",
			},
			{
				reviewRequestId: "review-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-2",
				principalSigningInviteSentAt: new Date("2026-10-10T02:00:00.000Z"),
				status: "pending_signatures",
				signingMode: "live",
			},
		])

		const result = await loadActiveIenSigningByReviewId([reviewRow()])

		expect(result.get("review-1")).toEqual({
			appointmentId: "apt-1",
			documentFileId: "file-2",
			linksSentAt: "2026-10-10T02:00:00.000Z",
		})
	})

	it("prefers a later live document over a pending pre-signed one for Sign IEN", async () => {
		mockLinkedProjects([
			{
				reviewRequestId: "review-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-presigned",
				principalSigningInviteSentAt: new Date("2026-10-10T01:00:00.000Z"),
				status: "pending_signatures",
				signingMode: "pre_signed",
			},
			{
				reviewRequestId: "review-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-live",
				principalSigningInviteSentAt: new Date("2026-10-10T02:00:00.000Z"),
				status: "pending_signatures",
				signingMode: "live",
			},
		])

		const result = await loadActiveIenSigningByReviewId([reviewRow()])

		expect(result.get("review-1")).toEqual({
			appointmentId: "apt-1",
			documentFileId: "file-live",
			linksSentAt: "2026-10-10T02:00:00.000Z",
		})
	})

	it("keeps a pending pre-signed document when no live Sign IEN link is ready yet", async () => {
		mockLinkedProjects([
			{
				reviewRequestId: "review-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-presigned",
				principalSigningInviteSentAt: new Date("2026-10-10T01:00:00.000Z"),
				status: "pending_signatures",
				signingMode: "pre_signed",
			},
			{
				reviewRequestId: "review-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-live",
				principalSigningInviteSentAt: null,
				status: "pending_signatures",
				signingMode: "live",
			},
		])

		const result = await loadActiveIenSigningByReviewId([reviewRow()])

		expect(result.get("review-1")).toEqual({
			appointmentId: "apt-1",
			documentFileId: "file-presigned",
			linksSentAt: "2026-10-10T01:00:00.000Z",
		})
	})

	it("stays empty before the ENP sends signing links", async () => {
		mockLinkedProjects([
			{
				reviewRequestId: "review-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-1",
				principalSigningInviteSentAt: null,
				status: "pending_signatures",
				signingMode: "live",
			},
		])
		mockFallbackProjects([
			{
				id: "qs-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-1",
				principalSigningInviteSentAt: null,
				status: "pending_signatures",
				signingMode: "live",
			},
		])

		const result = await loadActiveIenSigningByReviewId([reviewRow()])

		expect(result.has("review-1")).toBe(false)
	})

	it("stays empty once every document is completed", async () => {
		mockLinkedProjects([
			{
				reviewRequestId: "review-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-1",
				principalSigningInviteSentAt: new Date("2026-10-10T01:00:00.000Z"),
				status: "completed",
				signingMode: "live",
			},
		])
		mockFallbackProjects([
			{
				id: "qs-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-1",
				principalSigningInviteSentAt: new Date("2026-10-10T01:00:00.000Z"),
				status: "completed",
				signingMode: "live",
			},
		])

		const result = await loadActiveIenSigningByReviewId([reviewRow()])

		expect(result.has("review-1")).toBe(false)
	})

	it("falls back to activeQuicksignProjectId when no projects are file-linked", async () => {
		mockLinkedProjects([])
		mockFallbackProjects([
			{
				id: "qs-1",
				appointmentId: "apt-1",
				documentFileObjectId: "file-1",
				principalSigningInviteSentAt: new Date("2026-10-10T01:00:00.000Z"),
				status: "pending_signatures",
				signingMode: "live",
			},
		])

		const result = await loadActiveIenSigningByReviewId([reviewRow()])

		expect(result.get("review-1")).toEqual({
			appointmentId: "apt-1",
			documentFileId: "file-1",
			linksSentAt: "2026-10-10T01:00:00.000Z",
		})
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
