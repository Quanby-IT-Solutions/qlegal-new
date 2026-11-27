import { dataSubjectRequests } from "@repo/db/schema"

import { DELETION_RETENTION_NOTICE, deletionReference, PrivacyService } from "./privacy.service"

const mockInserted: Array<Record<string, unknown>> = []
let mockSelectQueue: unknown[][] = []
const mockSelects = { count: 0 }
let mockInsertReturns: unknown[] = []

jest.mock("@/common/database/database.client", () => {
	const selectChain = () => {
		const node: Record<string, unknown> = {}
		node.from = (table: unknown) => {
			expect(table).toBe(dataSubjectRequests)
			return node
		}
		node.where = () => node
		node.limit = async () => mockSelectQueue.shift() ?? []
		return node
	}
	return {
		db: {
			select: () => {
				mockSelects.count += 1
				return selectChain()
			},
			insert: (table: unknown) => {
				expect(table).toBe(dataSubjectRequests)
				const node: Record<string, unknown> = {}
				node.values = (values: Record<string, unknown>) => {
					mockInserted.push(values)
					return node
				}
				node.onConflictDoNothing = () => node
				node.returning = async () => mockInsertReturns
				return node
			},
		},
	}
})

const at = new Date("2026-11-28T00:00:00.000Z")

describe("PrivacyService.requestDeletion", () => {
	beforeEach(() => {
		mockInserted.length = 0
		mockSelectQueue = []
		mockInsertReturns = []
		mockSelects.count = 0
	})

	it("records a received deletion request and returns a receipt with the retention notice", async () => {
		mockSelectQueue = [[]]
		mockInsertReturns = [{ reference: "DEL-ABC", createdAt: at }]
		const receipt = await new PrivacyService().requestDeletion("u1", { idempotencyKey: "k1" })

		expect(mockInserted).toHaveLength(1)
		expect(mockInserted[0]).toMatchObject({
			userId: "u1",
			kind: "deletion",
			status: "received",
			idempotencyKey: "k1",
		})
		expect(mockInserted[0]!.createdAt).toBeInstanceOf(Date)
		expect(receipt).toEqual({
			reference: "DEL-ABC",
			submittedAt: at.toISOString(),
			retentionNotice: DELETION_RETENTION_NOTICE,
		})
	})

	it("returns the original receipt for a resubmission under the same key", async () => {
		mockSelectQueue = [[{ reference: "DEL-FIRST", createdAt: at }]]
		const receipt = await new PrivacyService().requestDeletion("u1", { idempotencyKey: "k1" })

		expect(mockInserted).toHaveLength(0)
		expect(receipt.reference).toBe("DEL-FIRST")
	})

	it("returns the winner's receipt when a concurrent resubmission takes the insert", async () => {
		mockSelectQueue = [[], [{ reference: "DEL-RACE", createdAt: at }]]
		mockInsertReturns = []
		const receipt = await new PrivacyService().requestDeletion("u1", { idempotencyKey: "k1" })
		expect(receipt.reference).toBe("DEL-RACE")
	})

	it("files without a key, and does not look one up", async () => {
		mockInsertReturns = [{ reference: "DEL-NOKEY", createdAt: at }]
		const receipt = await new PrivacyService().requestDeletion("u1", {})
		expect(mockInserted[0]).toMatchObject({ idempotencyKey: null })
		expect(receipt.reference).toBe("DEL-NOKEY")
		expect(mockSelects.count).toBe(0)
	})
})

describe("deletionReference", () => {
	it("is short, opaque and varies", () => {
		const a = deletionReference()
		expect(a).toMatch(/^DEL-[0-9A-F]{10}$/)
		expect(deletionReference()).not.toBe(a)
	})
})
