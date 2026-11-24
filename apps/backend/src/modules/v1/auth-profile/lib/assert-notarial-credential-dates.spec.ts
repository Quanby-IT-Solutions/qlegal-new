import { ORPCError } from "@orpc/server"

import {
	assertCommissionExpiryOnOrAfterRollDate,
	assertNotarialCredentialInput,
	parseProfileCalendarDate,
} from "./assert-notarial-credential-dates"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

/**
 * Avoid the `@repo/contracts` barrel (pulls ESM `@orpc/contract` Jest cannot parse).
 * Helpers mirror packages/contracts shared schemas + notarial credential validation.
 */
jest.mock("@repo/contracts", () => {
	const CALENDAR_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/
	const ROLL_NUMBER_REGEX = /^\d{1,6}$/
	const NPN_COMMISSION_REGEX = /^(?:NPN-\d{4}-\d{3,6}|\d{4}-\d{2})$/

	function isCalendarYmd(value: string): boolean {
		if (!CALENDAR_YMD_REGEX.test(value)) return false
		const [year, month, day] = value.split("-").map(part => Number(part))
		if (!year || !month || !day) return false
		const utc = new Date(Date.UTC(year, month - 1, day))
		return (
			utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
		)
	}

	function compareCalendarYmd(left: string, right: string): number {
		return left.localeCompare(right)
	}

	function collectNotarialCredentialIssues(
		input: Record<string, string | undefined>
	): Array<{ field: string; message: string }> {
		const issues: Array<{ field: string; message: string }> = []
		const rollNumber = input.rollNumber?.trim() ?? ""
		if (rollNumber && !ROLL_NUMBER_REGEX.test(rollNumber)) {
			issues.push({
				field: "rollNumber",
				message: "Enter a valid Roll of Attorneys number (1–6 digits, e.g. 29395).",
			})
		}

		const rollDate = input.rollDate?.trim() ?? ""
		if (rollDate && !isCalendarYmd(rollDate)) {
			issues.push({
				field: "rollDate",
				message: "Roll date must be a valid date (YYYY-MM-DD).",
			})
		}

		const commissionNumber = input.commissionNumber?.trim() ?? ""
		if (commissionNumber && !NPN_COMMISSION_REGEX.test(commissionNumber)) {
			issues.push({
				field: "commissionNumber",
				message: "Enter a valid NPN (e.g. NPN-2026-00013 or 0771-25).",
			})
		}

		const commissionExpiry = input.commissionExpiry?.trim() ?? ""
		if (commissionExpiry && !isCalendarYmd(commissionExpiry)) {
			issues.push({
				field: "commissionExpiry",
				message: "Commission valid until must be a valid date (YYYY-MM-DD).",
			})
		}

		if (
			rollDate &&
			commissionExpiry &&
			isCalendarYmd(rollDate) &&
			isCalendarYmd(commissionExpiry) &&
			compareCalendarYmd(commissionExpiry, rollDate) < 0
		) {
			issues.push({
				field: "commissionExpiry",
				message: "Commission valid until must be on or after the roll date.",
			})
		}

		return issues
	}

	return {
		isCalendarYmd,
		compareCalendarYmd,
		collectNotarialCredentialIssues,
	}
})

describe("parseProfileCalendarDate", () => {
	it("parses a valid YYYY-MM-DD into noon UTC", () => {
		expect(parseProfileCalendarDate("2026-03-13", "Roll date")).toEqual(
			new Date("2026-03-13T12:00:00.000Z")
		)
	})

	it("trims surrounding whitespace before parsing", () => {
		expect(parseProfileCalendarDate("  2026-03-13  ", "Roll date")).toEqual(
			new Date("2026-03-13T12:00:00.000Z")
		)
	})

	it("throws BAD_REQUEST for invalid calendar dates", () => {
		expect(() => parseProfileCalendarDate("03/13/2026", "Roll date")).toThrow(ORPCError)
		try {
			parseProfileCalendarDate("not-a-date", "Commission valid until")
		} catch (error) {
			expect(error).toMatchObject({
				code: "BAD_REQUEST",
				message: "Commission valid until must be a valid calendar date (YYYY-MM-DD).",
			})
		}
	})
})

describe("assertCommissionExpiryOnOrAfterRollDate", () => {
	it("no-ops when either date is missing", () => {
		expect(() => assertCommissionExpiryOnOrAfterRollDate(null, "2030-01-01")).not.toThrow()
		expect(() => assertCommissionExpiryOnOrAfterRollDate("2020-01-01", undefined)).not.toThrow()
		expect(() => assertCommissionExpiryOnOrAfterRollDate("  ", "2030-01-01")).not.toThrow()
	})

	it("no-ops when either value is not a calendar YMD", () => {
		expect(() => assertCommissionExpiryOnOrAfterRollDate("not-a-date", "2030-01-01")).not.toThrow()
		expect(() => assertCommissionExpiryOnOrAfterRollDate("2020-01-01", "Jan 1, 2030")).not.toThrow()
	})

	it("allows commission expiry on or after the roll date", () => {
		expect(() => assertCommissionExpiryOnOrAfterRollDate("2020-01-01", "2020-01-01")).not.toThrow()
		expect(() => assertCommissionExpiryOnOrAfterRollDate("2020-01-01", "2030-01-01")).not.toThrow()
	})

	it("throws when commission expiry is before the commission start date", () => {
		expect(() => assertCommissionExpiryOnOrAfterRollDate("2025-06-01", "2024-12-31")).toThrow(
			ORPCError
		)
		try {
			assertCommissionExpiryOnOrAfterRollDate(" 2025-06-01 ", " 2024-12-31 ")
		} catch (error) {
			expect(error).toMatchObject({
				code: "BAD_REQUEST",
				message: "Commission valid until must be on or after the commission start date.",
			})
		}
	})
})

describe("assertNotarialCredentialInput", () => {
	it("no-ops when every field is undefined", () => {
		expect(() => assertNotarialCredentialInput({})).not.toThrow()
		expect(() =>
			assertNotarialCredentialInput({
				rollNumber: undefined,
				commissionExpiry: undefined,
			})
		).not.toThrow()
	})

	it("accepts valid credential fields", () => {
		expect(() =>
			assertNotarialCredentialInput({
				rollNumber: "29395",
				rollDate: "2010-05-01",
				commissionNumber: "NPN-2026-00013",
				commissionExpiry: "2030-01-01",
			})
		).not.toThrow()
	})

	it("throws the first credential issue message", () => {
		expect(() =>
			assertNotarialCredentialInput({
				rollNumber: "not-digits",
			})
		).toThrow(ORPCError)
		try {
			assertNotarialCredentialInput({
				rollNumber: "abc",
				commissionNumber: "bad",
			})
		} catch (error) {
			expect(error).toMatchObject({
				code: "BAD_REQUEST",
				message: expect.stringContaining("Roll of Attorneys"),
			})
		}
	})

	it("throws when commission expiry is before roll date", () => {
		expect(() =>
			assertNotarialCredentialInput({
				rollDate: "2025-01-01",
				commissionExpiry: "2024-01-01",
			})
		).toThrow(ORPCError)
		try {
			assertNotarialCredentialInput({
				rollDate: "2025-01-01",
				commissionExpiry: "2024-01-01",
			})
		} catch (error) {
			expect(error).toMatchObject({
				code: "BAD_REQUEST",
				message: "Commission valid until must be on or after the roll date.",
			})
		}
	})
})
