import { readFileSync } from "node:fs"
import { join } from "node:path"

import { allocateEnbEntries } from "./enb-entry-allocation"
import {
	AWAITING_NOTARIZATION_REASON,
	pickLinkedEntryNumbers,
	reserveEnbEntriesForPaidQuote,
	SESSION_ENDED_WITHOUT_NOTARIZATION_REASON,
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
		quicksignProjectId: "quicksignProjectId",
	},
	quicksignProjects: {
		id: "id",
		appointmentId: "appointmentId",
		documentFileObjectId: "documentFileObjectId",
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
		expect(SESSION_ENDED_WITHOUT_NOTARIZATION_REASON).toBe("Session ended without notarization")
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

/**
 * An executor whose selects resolve, in call order, to the scripted rows; updates and
 * inserts are recorded. Every reserve read is awaited in sequence, so the order is fixed.
 */
function scriptedExecutor(results: unknown[][]) {
	const updates: Record<string, unknown>[] = []
	const inserts: Record<string, unknown>[] = []
	const builder = (rows: unknown[]) => {
		const query: Record<string, unknown> = {}
		for (const method of ["from", "where", "innerJoin", "orderBy", "limit"]) {
			query[method] = () => query
		}
		query.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
			Promise.resolve(rows).then(resolve, reject)
		return query
	}
	const executor = {
		select: jest.fn(() => builder(results.shift() ?? [])),
		update: jest.fn(() => ({
			set: (values: Record<string, unknown>) => ({
				where: async () => {
					updates.push(values)
				},
			}),
		})),
		insert: jest.fn(() => ({
			values: async (values: Record<string, unknown>) => {
				inserts.push(values)
			},
		})),
		execute: jest.fn(),
	}
	return { executor, updates, inserts }
}

const confirmedApt = {
	id: "apt-1",
	enpUserId: "enp-1",
	status: "in_session",
	appointmentPurpose: "notarization",
	notarizationType: "jurat",
	title: "Affidavit",
	scheduledAt: new Date("2026-12-02T03:00:00.000Z"),
}
const quicksignDoc = {
	fileObjectId: "qs-file",
	displayName: "Affidavit of Parental Consent",
	documentType: null,
	notarizationType: "jurat",
	edstEntryNumber: null,
	createdAt: new Date("2026-12-02T03:05:00.000Z"),
}

describe("reserveEnbEntriesForPaidQuote: IEN entry linked through the QuickSign project (BC-14)", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("locks the review file's entry for the QuickSign document and retargets the orphan act", async () => {
		const { executor, updates, inserts } = scriptedExecutor([
			[confirmedApt],
			[quicksignDoc],
			// appointment acts: only the reservation made on the review upload's file
			[
				{
					description: "qlegal-file:review-file",
					entryNumber: "14-008-12-2026",
					completionStatus: "incomplete",
				},
			],
			// review files linked through quicksign_projects.document_file_object_id
			[{ fileObjectId: "qs-file", edstEntryNumber: "14-008-12-2026" }],
			// syncEntryNumber: appointments holding the file, then review requests
			[{ id: "apt-1" }],
			[],
			// findExistingDraft: none by file marker, the orphan by locked entry
			[],
			[
				{
					id: "act-orphan",
					entryNumber: "14-008-12-2026",
					description: "qlegal-file:review-file",
				},
			],
		])

		await expect(reserveEnbEntriesForPaidQuote("apt-1", executor as never)).resolves.toBe(0)
		expect(allocateEnbEntries).not.toHaveBeenCalled()
		expect(inserts).toEqual([])
		expect(updates[0]).toEqual({ edstEntryNumber: "14-008-12-2026" })
		expect(updates[1]).toMatchObject({
			description: "qlegal-file:qs-file",
			title: "Affidavit of Parental Consent",
		})
		expect(updates).toHaveLength(2)
	})

	it("keeps the number of an act already sealed for the document and backfills its row", async () => {
		const { executor, updates, inserts } = scriptedExecutor([
			[confirmedApt],
			[quicksignDoc],
			[
				{
					description: "qlegal-file:review-file",
					entryNumber: "14-008-12-2026",
					completionStatus: "incomplete",
				},
				{
					description: "qlegal-file:qs-file",
					entryNumber: "15-009-12-2026",
					completionStatus: "completed",
				},
			],
			[{ fileObjectId: "qs-file", edstEntryNumber: "14-008-12-2026" }],
			[{ id: "apt-1" }],
			[],
			[{ id: "act-real", entryNumber: "15-009-12-2026", description: "qlegal-file:qs-file" }],
		])

		await expect(reserveEnbEntriesForPaidQuote("apt-1", executor as never)).resolves.toBe(0)
		expect(allocateEnbEntries).not.toHaveBeenCalled()
		expect(inserts).toEqual([])
		expect(updates).toEqual([{ edstEntryNumber: "15-009-12-2026" }])
	})

	it("still allocates a new number when nothing is linked", async () => {
		const { executor, inserts } = scriptedExecutor([
			[confirmedApt],
			[quicksignDoc],
			[],
			[],
			// syncEntryNumber, then findExistingDraft (none by file, none by entry)
			[{ id: "apt-1" }],
			[],
			[],
			[],
		])

		await expect(reserveEnbEntriesForPaidQuote("apt-1", executor as never)).resolves.toBe(2)
		expect(allocateEnbEntries).toHaveBeenCalledTimes(1)
		expect(inserts).toHaveLength(1)
		expect(inserts[0]).toMatchObject({ description: "qlegal-file:qs-file" })
	})

	it("reserves one act when a meeting has a real document and a session recording", async () => {
		const recordingDoc = {
			fileObjectId: "rec-file",
			displayName: "Session recording 2026-12-07T07:21:22.842Z",
			documentType: "SESSION_RECORDING",
			notarizationType: null,
			edstEntryNumber: null,
			createdAt: new Date("2026-12-07T07:21:22.842Z"),
		}
		const { executor, inserts } = scriptedExecutor([
			[confirmedApt],
			[quicksignDoc, recordingDoc],
			[],
			[],
			[{ id: "apt-1" }],
			[],
			[],
			[],
		])

		await expect(reserveEnbEntriesForPaidQuote("apt-1", executor as never)).resolves.toBe(2)
		expect(allocateEnbEntries).toHaveBeenCalledTimes(1)
		expect(allocateEnbEntries).toHaveBeenCalledWith(expect.anything(), 1, expect.any(Date))
		expect(inserts).toHaveLength(1)
		expect(inserts[0]).toMatchObject({ description: "qlegal-file:qs-file" })
	})

	it("does not reserve an act when the only meeting document is a session recording", async () => {
		const recordingDoc = {
			fileObjectId: "rec-file",
			displayName: "Session recording 2026-12-07T07:21:22.842Z",
			documentType: "SESSION_RECORDING",
			notarizationType: null,
			edstEntryNumber: null,
			createdAt: new Date("2026-12-07T07:21:22.842Z"),
		}
		const { executor, inserts } = scriptedExecutor([[confirmedApt], [recordingDoc]])

		await expect(reserveEnbEntriesForPaidQuote("apt-1", executor as never)).resolves.toBe(0)
		expect(allocateEnbEntries).not.toHaveBeenCalled()
		expect(inserts).toEqual([])
	})
})


describe("pickLinkedEntryNumbers (BC-14)", () => {
	it("does not take a linked entry another live document's act already holds", () => {
		const picked = pickLinkedEntryNumbers(
			["doc-b"],
			["doc-a", "doc-b"],
			[{ description: "qlegal-file:doc-a", entryNumber: "7-001-12-2026", completionStatus: "completed" }],
			[{ fileObjectId: "doc-b", edstEntryNumber: "7-001-12-2026" }]
		)
		expect(picked.size).toBe(0)
	})

	it("ignores voided acts and prefers a completed act marked for the file", () => {
		const picked = pickLinkedEntryNumbers(
			["doc-a"],
			["doc-a"],
			[
				{ description: "qlegal-file:doc-a", entryNumber: "3-001-12-2026", completionStatus: "void" },
				{ description: "qlegal-file:doc-a", entryNumber: "4-001-12-2026", completionStatus: "incomplete" },
				{ description: "qlegal-file:doc-a", entryNumber: "5-002-12-2026", completionStatus: "completed" },
			],
			[]
		)
		expect(picked.get("doc-a")).toBe("5-002-12-2026")
	})
})
