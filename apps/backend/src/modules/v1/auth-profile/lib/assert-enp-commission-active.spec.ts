import { db } from "@/common/database/database.client"
import { isCommissionApplicationsModuleEnabled } from "@/modules/v1/platform-modules/lib/commission-applications-module"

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
		submittedAt: "submittedAt",
	},
	enpCommissions: {
		id: "id",
		enpUserId: "enpUserId",
		status: "status",
		termEndDate: "termEndDate",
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
	desc: jest.fn((...args: unknown[]) => args),
	gte: jest.fn((...args: unknown[]) => args),
}))

jest.mock("@/modules/v1/platform-modules/lib/commission-applications-module", () => ({
	isCommissionApplicationsModuleEnabled: jest.fn().mockResolvedValue(true),
}))

jest.mock("./enp-commission-validation", () => {
	const actual = jest.requireActual(
		"./enp-commission-validation"
	) as typeof import("./enp-commission-validation")
	return {
		...actual,
		deriveEnpCommissionValidation: jest.fn(actual.deriveEnpCommissionValidation),
		applyAccreditationCommissionBlock: jest.fn(actual.applyAccreditationCommissionBlock),
	}
})

type CommissionRow = {
	commissionCertificateStatus: "none" | "pending" | "approved" | "rejected"
	certificateStatus: "none" | "certified" | "revoked"
	commissionValidUntil: Date | null
	commissionExpiryNoticeDismissals: string[]
	commissionExpiryNoticeSnoozeUntil: Date | null
	scCommissionStatus: string | null
	/** The credentials the notarial certificate prints; all must be filled to notarize. */
	rollNo: string | null
	rollDate: Date | null
	npnCommissionNo: string | null
	ptrNo: string | null
	ptrLocation: string | null
	ptrDate: Date | null
	ibpNo: string | null
	ibpDate: string | null
	ibpChapter: string | null
	mcleStatus: "newly_admitted" | "practicing" | null
	mclePeriod: string | null
	mcleNo: string | null
	mcleDate: Date | null
	notaryAddress: string | null
	cityProvince: string | null
	ulasCompliance: string | null
}

function createCommissionRow(overrides?: Partial<CommissionRow>): CommissionRow {
	return {
		commissionCertificateStatus: "approved",
		certificateStatus: "certified",
		commissionValidUntil: new Date("2030-01-01T12:00:00.000Z"),
		commissionExpiryNoticeDismissals: [],
		commissionExpiryNoticeSnoozeUntil: null,
		scCommissionStatus: "active",
		// A complete certificate set: these tests are about the commission, and an incomplete
		// profile is now its own refusal.
		rollNo: "29395",
		rollDate: new Date("2026-10-10T00:00:00.000Z"),
		npnCommissionNo: "NPN-2026-00013",
		ptrNo: "6034312",
		ptrLocation: "Mandaluyong City",
		ptrDate: new Date("2026-09-30T00:00:00.000Z"),
		ibpNo: "583375",
		ibpDate: "Dec 18, 2024 (for 2025)",
		ibpChapter: "Albay Chapter",
		mcleStatus: "practicing",
		mclePeriod: "Valid until 12/30/2026",
		mcleNo: "VIII-0012345",
		mcleDate: new Date("2025-04-14T00:00:00.000Z"),
		notaryAddress: "Notarial Office, Makati City",
		cityProvince: "Makati City, Metro Manila",
		ulasCompliance: "N/A",
		...overrides,
	}
}

function mockSelectSequence(results: unknown[][]) {
	const select = db.select as jest.Mock
	select.mockReset()
	for (const rows of results) {
		const limit = jest.fn().mockResolvedValue(rows)
		const orderBy = jest.fn().mockReturnValue({ limit })
		const where = jest.fn().mockReturnValue({ limit, orderBy })
		const from = jest.fn().mockReturnValue({ where })
		select.mockReturnValueOnce({ from })
	}
}

describe("assertEnpCommissionAllowsNotarialActs", () => {
	const moduleEnabledMock = isCommissionApplicationsModuleEnabled as jest.MockedFunction<
		typeof isCommissionApplicationsModuleEnabled
	>

	beforeEach(() => {
		jest.clearAllMocks()
		moduleEnabledMock.mockResolvedValue(true)
		;(deriveEnpCommissionValidation as jest.Mock).mockImplementation(
			(
				jest.requireActual(
					"./enp-commission-validation"
				) as typeof import("./enp-commission-validation")
			).deriveEnpCommissionValidation
		)
	})

	it("returns ok when profile is valid and ENA has granted an active commission", async () => {
		mockSelectSequence([[createCommissionRow()], [{ id: "commission-1" }]])

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({ ok: true })
	})

	it("returns failure when ENP profile is missing", async () => {
		mockSelectSequence([[]])

		await expect(assertEnpCommissionAllowsNotarialActs("missing")).resolves.toEqual({
			ok: false,
			detail: "ENP profile is required.",
		})
	})

	it("blocks an ENP whose commission certificate is not approved", async () => {
		mockSelectSequence([
			[createCommissionRow({ commissionCertificateStatus: "none", certificateStatus: "none" })],
		])

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({
			ok: false,
			detail:
				"Upload your ENP Commission Certificate and wait for Superadmin approval before notarizing.",
		})
	})

	it("blocks course-certified lawyers without an approved commission certificate", async () => {
		mockSelectSequence([
			[
				createCommissionRow({
					commissionCertificateStatus: "none",
					certificateStatus: "certified",
				}),
			],
			[{ id: "commission-1" }],
		])

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({
			ok: false,
			detail:
				"Upload your ENP Commission Certificate and wait for Superadmin approval before notarizing.",
		})
	})

	it("blocks when profile is valid but ENA has not granted accreditation yet", async () => {
		mockSelectSequence([[createCommissionRow()], [], []])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("grants your electronic notarial commission"),
		})
	})

	it("blocks with pending-hearing messaging when hearing is scheduled and not granted", async () => {
		mockSelectSequence([[createCommissionRow()], [], [{ status: "hearing_scheduled" }]])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("summary hearing scheduled"),
		})
	})

	it("skips accreditation blocks when Commission Applications module is disabled", async () => {
		moduleEnabledMock.mockResolvedValue(false)
		// profile + no grant; must not query applications when module is off
		mockSelectSequence([[createCommissionRow()], []])

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({ ok: true })
	})

	it("still blocks expired commissions when Commission Applications module is disabled", async () => {
		moduleEnabledMock.mockResolvedValue(false)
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

	it("returns block reason when commission is expired", async () => {
		mockSelectSequence([
			[
				createCommissionRow({
					commissionValidUntil: new Date("2020-01-01T12:00:00.000Z"),
				}),
			],
			[{ id: "commission-1" }],
		])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("expired"),
		})
	})

	it("returns block reason when certificate is revoked", async () => {
		mockSelectSequence([
			[createCommissionRow({ certificateStatus: "revoked" })],
			[{ id: "commission-1" }],
		])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("revoked"),
		})
	})

	it("returns block reason when SC commission status is unknown", async () => {
		mockSelectSequence([
			[createCommissionRow({ scCommissionStatus: "unknown" })],
			[{ id: "commission-1" }],
		])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")
		expect(result).toEqual({
			ok: false,
			detail: expect.stringContaining("unknown"),
		})
	})

	it("allows notarial acts while commission is only in warning tier when granted", async () => {
		const soon = new Date()
		soon.setUTCDate(soon.getUTCDate() + 25)
		mockSelectSequence([
			[createCommissionRow({ commissionValidUntil: soon })],
			[{ id: "commission-1" }],
		])

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({ ok: true })
	})

	it("falls back to a generic detail when blocked without a blockReason", async () => {
		mockSelectSequence([[createCommissionRow()], [{ id: "commission-1" }]])
		;(deriveEnpCommissionValidation as jest.Mock).mockReturnValueOnce({
			blocked: true,
			blockReason: null,
		})

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({
			ok: false,
			detail: "Your notarial commission is not active.",
		})
	})

	/**
	 * The profile has always said what is missing; nothing stopped the act. An ENP with no
	 * ULAS compliance and no IBP chapter could notarize, and the gap appeared on the finished
	 * certificate — where it cannot be fixed.
	 */
	it("refuses a notarial act while a certificate field is blank, naming it", async () => {
		mockSelectSequence([
			[createCommissionRow({ ulasCompliance: null, ibpChapter: null })],
			[{ id: "commission-1" }],
		])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")

		expect(result.ok).toBe(false)
		expect(result.ok === false && result.detail).toContain("Member of IBP chapter")
		expect(result.ok === false && result.detail).toContain("ULAS compliance")
	})

	it("treats N/A as a ULAS answer, because it is one", async () => {
		// "No compliance yet" is a thing the certificate prints, not a blank.
		mockSelectSequence([[createCommissionRow({ ulasCompliance: "N/A" })], [{ id: "commission-1" }]])

		await expect(assertEnpCommissionAllowsNotarialActs("enp-1")).resolves.toEqual({ ok: true })
	})

	it("names the commission problem first when there is one", async () => {
		// A revoked commission is the more useful answer than a list of blank fields.
		mockSelectSequence([
			[createCommissionRow({ certificateStatus: "revoked", ulasCompliance: null })],
			[{ id: "commission-1" }],
		])

		const result = await assertEnpCommissionAllowsNotarialActs("enp-1")

		expect(result.ok).toBe(false)
		expect(result.ok === false && result.detail).not.toContain("Complete your notarial")
	})
})
