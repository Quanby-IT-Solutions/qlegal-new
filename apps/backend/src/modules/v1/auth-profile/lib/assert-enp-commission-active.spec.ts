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
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("drizzle-orm", () => ({
	eq: jest.fn((...args: unknown[]) => args),
}))

jest.mock("./enp-commission-validation", () => {
	const actual = jest.requireActual(
		"./enp-commission-validation"
	) as typeof import("./enp-commission-validation")
	return {
		...actual,
		deriveEnpCommissionValidation: jest.fn(actual.deriveEnpCommissionValidation),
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

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValue({ from })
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
		mockSelectLimit([createCommissionRow()])

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({ ok: true })
	})

	it("returns failure when ENP profile is missing", async () => {
		mockSelectLimit([])

		await expect(assertEnpCommissionAllowsNotarialActs("missing")).resolves.toEqual({
			ok: false,
			detail: "ENP profile is required.",
		})
	})

	it("returns block reason when commission is expired", async () => {
		mockSelectLimit([
			createCommissionRow({
				commissionValidUntil: new Date("2020-01-01T12:00:00.000Z"),
			}),
		])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("expired"),
		})
	})

	it("returns block reason when certificate is revoked", async () => {
		mockSelectLimit([createCommissionRow({ certificateStatus: "revoked" })])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("revoked"),
		})
	})

	it("returns block reason when SC commission status is unknown", async () => {
		mockSelectLimit([createCommissionRow({ scCommissionStatus: "unknown" })])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("unknown"),
		})
	})

	it("allows notarial acts while commission is only in warning tier", async () => {
		const soon = new Date()
		soon.setUTCDate(soon.getUTCDate() + 25)
		mockSelectLimit([createCommissionRow({ commissionValidUntil: soon })])

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({ ok: true })
	})

	it("falls back to a generic detail when blocked without a blockReason", async () => {
		mockSelectLimit([createCommissionRow()])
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
