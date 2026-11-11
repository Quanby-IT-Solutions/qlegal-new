import { db } from "@/common/database/database.client"

import { assertGovernmentIdAllowsNotarialActs } from "./assert-government-id-allows-notarial-acts"

jest.mock("@repo/db/schema", () => ({
	enpProfiles: {
		userId: "userId",
		governmentIdValidUntil: "governmentIdValidUntil",
		governmentIdExpiryNoticeDismissals: "governmentIdExpiryNoticeDismissals",
		governmentIdExpiryNoticeSnoozeUntil: "governmentIdExpiryNoticeSnoozeUntil",
	},
	clientProfiles: {
		userId: "userId",
		governmentIdValidUntil: "governmentIdValidUntil",
		governmentIdExpiryNoticeDismissals: "governmentIdExpiryNoticeDismissals",
		governmentIdExpiryNoticeSnoozeUntil: "governmentIdExpiryNoticeSnoozeUntil",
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

type GovIdRow = {
	governmentIdValidUntil: Date | null
	governmentIdExpiryNoticeDismissals: string[]
	governmentIdExpiryNoticeSnoozeUntil: Date | null
}

function createGovIdRow(overrides?: Partial<GovIdRow>): GovIdRow {
	return {
		governmentIdValidUntil: new Date("2030-01-01T12:00:00.000Z"),
		governmentIdExpiryNoticeDismissals: [],
		governmentIdExpiryNoticeSnoozeUntil: null,
		...overrides,
	}
}

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
}

describe("assertGovernmentIdAllowsNotarialActs", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns ok for an ENP with a valid government ID", async () => {
		mockSelectLimit([createGovIdRow()])

		await expect(assertGovernmentIdAllowsNotarialActs("enp-1")).resolves.toEqual({ ok: true })
		expect(db.select).toHaveBeenCalledTimes(1)
	})

	it("returns failure when ENP government ID is expired", async () => {
		mockSelectLimit([
			createGovIdRow({
				governmentIdValidUntil: new Date("2020-01-01T12:00:00.000Z"),
			}),
		])

		await expect(assertGovernmentIdAllowsNotarialActs("enp-1")).resolves.toEqual({
			ok: false,
			detail: expect.stringContaining("expired"),
		})
		expect(db.select).toHaveBeenCalledTimes(1)
	})

	it("blocks an ENP on the Manila day after expiry and still allows a client during grace", async () => {
		const recent = new Date()
		recent.setUTCDate(recent.getUTCDate() - 1)
		recent.setUTCHours(12, 0, 0, 0)

		mockSelectLimit([createGovIdRow({ governmentIdValidUntil: recent })])
		await expect(assertGovernmentIdAllowsNotarialActs("enp-1")).resolves.toEqual({
			ok: false,
			detail: expect.stringContaining("expired"),
		})

		mockSelectLimit([])
		mockSelectLimit([createGovIdRow({ governmentIdValidUntil: recent })])
		await expect(assertGovernmentIdAllowsNotarialActs("client-1")).resolves.toEqual({ ok: true })
	})

	it("returns ok for ENP when government ID is only in warning tier", async () => {
		const soon = new Date()
		soon.setUTCDate(soon.getUTCDate() + 25)
		mockSelectLimit([createGovIdRow({ governmentIdValidUntil: soon })])

		await expect(assertGovernmentIdAllowsNotarialActs("enp-1")).resolves.toEqual({ ok: true })
	})

	it("returns ok for ENP when no government ID expiry is on file", async () => {
		mockSelectLimit([createGovIdRow({ governmentIdValidUntil: null })])

		await expect(assertGovernmentIdAllowsNotarialActs("enp-1")).resolves.toEqual({ ok: true })
	})

	it("falls back to client profile when ENP profile is missing", async () => {
		mockSelectLimit([])
		mockSelectLimit([createGovIdRow()])

		await expect(assertGovernmentIdAllowsNotarialActs("client-1")).resolves.toEqual({ ok: true })
		expect(db.select).toHaveBeenCalledTimes(2)
	})

	it("returns failure when client government ID is expired", async () => {
		mockSelectLimit([])
		mockSelectLimit([
			createGovIdRow({
				governmentIdValidUntil: new Date("2020-01-01T12:00:00.000Z"),
			}),
		])

		await expect(assertGovernmentIdAllowsNotarialActs("client-1")).resolves.toEqual({
			ok: false,
			detail: expect.stringContaining("expired"),
		})
	})

	it("returns ok when neither ENP nor client profile exists", async () => {
		mockSelectLimit([])
		mockSelectLimit([])

		await expect(assertGovernmentIdAllowsNotarialActs("orphan")).resolves.toEqual({ ok: true })
	})
})
