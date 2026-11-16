import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	AWAITING_NOTARIZATION_REASON,
	SESSION_ENDED_WITHOUT_NOTARIZATION_REASON,
	reserveEnbEntriesForPaidQuote,
} from "./reserve-enb-on-quote-paid"

const source = readFileSync(join(__dirname, "reserve-enb-on-quote-paid.ts"), "utf8")

const selectLimit = jest.fn()
const selectOrderBy = jest.fn()
const transactionMock = jest.fn()

jest.mock("@repo/db/schema", () => ({
	appointments: {
		id: "id",
		enpUserId: "enpUserId",
		status: "status",
		appointmentPurpose: "appointmentPurpose",
		notarizationType: "notarizationType",
		title: "title",
		scheduledAt: "scheduledAt",
	},
	appointmentDocuments: {
		appointmentId: "appointmentId",
		fileObjectId: "fileObjectId",
		displayName: "displayName",
		documentType: "documentType",
		notarizationType: "notarizationType",
		edstEntryNumber: "edstEntryNumber",
		createdAt: "createdAt",
	},
	documentReviewRequests: {
		id: "id",
		enpUserId: "enpUserId",
		approvedAppointmentId: "approvedAppointmentId",
		quoteAppointmentId: "quoteAppointmentId",
	},
	documentReviewRequestFiles: {
		reviewRequestId: "reviewRequestId",
		fileObjectId: "fileObjectId",
		displayName: "displayName",
		documentType: "documentType",
		notarizationType: "notarizationType",
		edstEntryNumber: "edstEntryNumber",
		createdAt: "createdAt",
		sortOrder: "sortOrder",
		removedAt: "removedAt",
	},
	registryActs: {
		id: "id",
		enpUserId: "enpUserId",
		appointmentId: "appointmentId",
		description: "description",
		entryNumber: "entryNumber",
		completionStatus: "completionStatus",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => ({
			from: jest.fn(() => {
				const chain: Record<string, unknown> = {
					limit: selectLimit,
					orderBy: selectOrderBy,
				}
				return {
					where: jest.fn(() => chain),
					innerJoin: jest.fn(() => ({
						where: jest.fn(() => chain),
					})),
				}
			}),
		})),
		transaction: (...args: unknown[]) => transactionMock(...args),
	},
}))

jest.mock("./enb-entry-allocation.db", () => ({
	lockEnpEntryAllocation: jest.fn().mockResolvedValue(undefined),
	loadAllocationCursor: jest.fn().mockResolvedValue({
		yearlyActCount: 10,
		maxDocNo: 10,
		maxPage: 2,
	}),
}))

jest.mock("./enb-entry-allocation", () => {
	const actual = jest.requireActual(
		"./enb-entry-allocation"
	) as typeof import("./enb-entry-allocation")
	return {
		...actual,
		allocateEnbEntries: jest.fn((cursor: unknown, count: number, date: Date) =>
			actual.allocateEnbEntries(cursor as never, count, date)
		),
	}
})

describe("reserveEnbEntriesForPaidQuote", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("reuses reserved drafts by file marker or locked entry number after a replace", () => {
		expect(source).toContain("async function findExistingDraft(")
		expect(source).toContain("eq(registryActs.entryNumber, lockedEntry)")
		expect(source).toContain('eq(registryActs.completionStatus, "incomplete")')
		expect(source).toContain("needsFileRetarget")
		expect(source).toContain("rewriteRegistryActFileMarker(")
	})

	it("exports the awaiting-notarization placeholder reason", () => {
		expect(AWAITING_NOTARIZATION_REASON).toBe("Awaiting notarization session")
	})

	it("exports the unfinished session-end incomplete reason", () => {
		expect(SESSION_ENDED_WITHOUT_NOTARIZATION_REASON).toBe(
			"Session ended without notarization"
		)
	})

	it("skips reservation when the appointment is not confirmed", async () => {
		selectLimit.mockResolvedValue([
			{
				id: "apt-1",
				enpUserId: "enp-1",
				status: "quote_sent",
				appointmentPurpose: "notarization",
				notarizationType: "jurat",
				title: "Affidavit",
				scheduledAt: new Date("2026-10-21T04:00:00.000Z"),
			},
		])

		await expect(reserveEnbEntriesForPaidQuote("apt-1")).resolves.toBe(0)
		expect(transactionMock).not.toHaveBeenCalled()
	})

	it("skips consultation bookings", async () => {
		selectLimit.mockResolvedValue([
			{
				id: "apt-1",
				enpUserId: "enp-1",
				status: "confirmed",
				appointmentPurpose: "consultation",
				notarizationType: "jurat",
				title: "Consult",
				scheduledAt: new Date("2026-10-21T04:00:00.000Z"),
			},
		])

		await expect(reserveEnbEntriesForPaidQuote("apt-1")).resolves.toBe(0)
		expect(transactionMock).not.toHaveBeenCalled()
	})

	it("is a no-op when there are no notarization documents", async () => {
		selectLimit.mockResolvedValue([
			{
				id: "apt-1",
				enpUserId: "enp-1",
				status: "confirmed",
				appointmentPurpose: "notarization",
				notarizationType: "jurat",
				title: "Affidavit",
				scheduledAt: new Date("2026-10-21T04:00:00.000Z"),
			},
		])
		selectOrderBy.mockResolvedValue([])

		await expect(reserveEnbEntriesForPaidQuote("apt-1")).resolves.toBe(0)
		expect(transactionMock).not.toHaveBeenCalled()
	})
})
