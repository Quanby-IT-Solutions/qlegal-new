import { db } from "@/common/database/database.client"

import { assertEnpCommissionAllowsNotarialActs } from "./assert-enp-commission-active"
import { deriveEnpCommissionValidation } from "./enp-commission-validation"

jest.mock("@repo/db/schema", () => ({
	enpProfiles: {
		userId: "userId",
		certificateStatus: "certificateStatus",
		commissionValidUntil: "commissionValidUntil",
		commissionExpiryNoticeDismissals: "commissionExpiryNoticeDismissals",
		commissionExpiryNoticeSnoozeUntil: "commissionExpiryNoticeSnoozeUntil",
		scCommissionStatus: "scCommissionStatus",
	},
	enpCommissionApplications: {
		id: "id",
		applicantUserId: "applicantUserId",
		status: "status",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("drizzle-orm", () => ({
	eq: jest.fn((...args: unknown[]) => args),
	and: jest.fn((...args: unknown[]) => args),
}))

jest.mock("./enp-commission-validation", () => {
	const actual = jest.requireActual(
		"./enp-commission-validation"
	) as typeof import("./enp-commission-validation")
	return {
		...actual,
		deriveEnpCommissionValidation: jest.fn(actual.deriveEnpCommissionValidation),
		applyPendingHearingCommissionBlock: jest.fn(actual.applyPendingHearingCommissionBlock),
	}
})

type CommissionRow = {
	certificateStatus: "none" | "certified" | "revoked"
	commissionValidUntil: Date | null
	commissionExpiryNoticeDismissals: string[]
	commissionExpiryNoticeSnoozeUntil: Date | null
	scCommissionStatus: string | null
}

function createCommissionRow(overrides?: Partial<CommissionRow>): CommissionRow {
	return {
		certificateStatus: "certified",
		commissionValidUntil: new Date("2030-01-01T12:00:00.000Z"),
		commissionExpiryNoticeDismissals: [],
		commissionExpiryNoticeSnoozeUntil: null,
		scCommissionStatus: "active",
		...overrides,
	}
}

function mockSelectSequence(results: unknown[][]) {
	const select = db.select as jest.Mock
	select.mockReset()
	for (const rows of results) {
		const limit = jest.fn().mockResolvedValue(rows)
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		select.mockReturnValueOnce({ from })
	}
}

describe("assertEnpCommissionAllowsNotarialActs", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		;(deriveEnpCommissionValidation as jest.Mock).mockImplementation(
			(
				jest.requireActual(
					"./enp-commission-validation"
				) as typeof import("./enp-commission-validation")
			).deriveEnpCommissionValidation
		)
	})

	it("returns ok when commission validation is not blocked", async () => {
		mockSelectSequence([[createCommissionRow()], []])

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({ ok: true })
	})

	it("returns failure when ENP profile is missing", async () => {
		mockSelectSequence([[]])

		await expect(assertEnpCommissionAllowsNotarialActs("missing")).resolves.toEqual({
			ok: false,
			detail: "ENP profile is required.",
		})
	})

	it("returns block reason when commission is expired", async () => {
		mockSelectSequence([
			[
				createCommissionRow({
					commissionValidUntil: new Date("2020-01-01T12:00:00.000Z"),
				}),
			],
			[],
		])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("expired"),
		})
	})

	it("returns block reason when certificate is revoked", async () => {
		mockSelectSequence([[createCommissionRow({ certificateStatus: "revoked" })], []])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("revoked"),
		})
	})

	it("returns block reason when SC commission status is unknown", async () => {
		mockSelectSequence([[createCommissionRow({ scCommissionStatus: "unknown" })], []])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("unknown"),
		})
	})

	it("allows notarial acts while commission is only in warning tier", async () => {
		const soon = new Date()
		soon.setUTCDate(soon.getUTCDate() + 25)
		mockSelectSequence([[createCommissionRow({ commissionValidUntil: soon })], []])

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({ ok: true })
	})

	it("blocks when a hearing-scheduled commission application is pending decision", async () => {
		mockSelectSequence([[createCommissionRow()], [{ id: "app-1" }]])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("summary hearing scheduled"),
		})
	})

	it("falls back to a generic detail when blocked without a blockReason", async () => {
		mockSelectSequence([[createCommissionRow()], []])
		;(deriveEnpCommissionValidation as jest.Mock).mockReturnValueOnce({
			blocked: true,
			blockReason: null,
		})

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({
			ok: false,
			detail: "Your notarial commission is not active.",
		})
	})
})
