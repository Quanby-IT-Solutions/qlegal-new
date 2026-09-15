import { describe, expect, it } from "vitest"

import { escapeCsvPhoneField, formatExportPhone } from "./export-admin-users"

describe("formatExportPhone", () => {
	it("returns em dash when phone is missing", () => {
		expect(formatExportPhone(null)).toBe("—")
		expect(formatExportPhone("")).toBe("—")
		expect(formatExportPhone("   ")).toBe("—")
	})

	it("normalizes Philippine mobiles to E.164", () => {
		expect(formatExportPhone("09171234567")).toBe("+639171234567")
		expect(formatExportPhone("+639171234567")).toBe("+639171234567")
		expect(formatExportPhone("639171234567")).toBe("+639171234567")
		expect(formatExportPhone("9171234567")).toBe("+639171234567")
	})

	it("keeps trimmed raw value when normalization fails", () => {
		expect(formatExportPhone(" not-a-phone ")).toBe("not-a-phone")
	})
})

describe("escapeCsvPhoneField", () => {
	it("leaves empty marker unquoted", () => {
		expect(escapeCsvPhoneField("—")).toBe("—")
	})

	it("wraps phone values with a tab prefix so Excel keeps text", () => {
		expect(escapeCsvPhoneField("+639171234567")).toBe('"\t+639171234567"')
		expect(escapeCsvPhoneField("09171234567")).toBe('"\t09171234567"')
	})

	it("escapes embedded double quotes", () => {
		expect(escapeCsvPhoneField('+63917"1234567')).toBe('"\t+63917""1234567"')
	})
})
