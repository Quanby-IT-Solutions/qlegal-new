import {
	countConsecutiveFaceAuthFailures,
	escalateRepeatedFaceAuthFailures,
} from "./escalate-face-auth-failures"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
		insert: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: { HYPERVERGE_FACEAUTH_MAX_DAILY_FAILURES: 3 },
}))

const mismatch = (minute: number) => ({
	status: "fail",
	decisionJson: { isApproved: false, faceAuthMatch: "no" },
	createdAt: new Date(`2026-09-28T01:${String(minute).padStart(2, "0")}:00.000Z`),
})
const livenessFail = (minute: number) => ({
	status: "fail",
	decisionJson: { isApproved: false, message: "No live face" },
	createdAt: new Date(`2026-09-28T01:${String(minute).padStart(2, "0")}:00.000Z`),
})
const pass = (minute: number) => ({
	status: "pass",
	decisionJson: { isApproved: true, faceAuthMatch: "yes" },
	createdAt: new Date(`2026-09-28T01:${String(minute).padStart(2, "0")}:00.000Z`),
})

describe("countConsecutiveFaceAuthFailures", () => {
	it("counts only face-auth mismatches since the latest pass", () => {
		expect(
			countConsecutiveFaceAuthFailures([
				mismatch(1),
				pass(2),
				mismatch(3),
				livenessFail(4),
				mismatch(5),
			])
		).toBe(2)
	})

	it("returns 0 when the latest attempt passed", () => {
		expect(countConsecutiveFaceAuthFailures([mismatch(1), mismatch(2), pass(3)])).toBe(0)
	})
})

describe("escalateRepeatedFaceAuthFailures", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
		update: jest.Mock
		insert: jest.Mock
	}
	const now = new Date("2026-09-28T02:00:00.000Z")

	function selectReturning(rows: unknown[]) {
		return { from: () => ({ where: async () => rows }) }
	}

	function updateReturning(rows: unknown[]) {
		return { set: () => ({ where: () => ({ returning: async () => rows }) }) }
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.insert.mockReturnValue({ values: async () => undefined })
	})

	it("does not reset below the threshold", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([mismatch(1), mismatch(2)]))
			.mockReturnValueOnce(selectReturning([]))

		await expect(escalateRepeatedFaceAuthFailures("user-1", now)).resolves.toEqual({
			reset: false,
			failures: 2,
		})
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("resets a verified profile to unverified and audits it at the threshold", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([mismatch(1), mismatch(2)]))
			.mockReturnValueOnce(selectReturning([mismatch(3)]))
		mockDb.update
			.mockReturnValueOnce(updateReturning([{ subOrgId: "org-1" }]))
			.mockReturnValueOnce(updateReturning([]))

		await expect(escalateRepeatedFaceAuthFailures("user-1", now)).resolves.toEqual({
			reset: true,
			failures: 3,
		})
		expect(mockDb.update).toHaveBeenCalledTimes(2)
		expect(mockDb.insert).toHaveBeenCalledTimes(1)
	})

	it("does not audit when no verified profile was reset", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([mismatch(1), mismatch(2), mismatch(3)]))
			.mockReturnValueOnce(selectReturning([]))
		mockDb.update.mockReturnValueOnce(updateReturning([])).mockReturnValueOnce(updateReturning([]))

		await expect(escalateRepeatedFaceAuthFailures("user-1", now)).resolves.toEqual({
			reset: false,
			failures: 3,
		})
		expect(mockDb.insert).not.toHaveBeenCalled()
	})
})
