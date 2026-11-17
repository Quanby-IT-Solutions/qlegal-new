import { describe, expect, it, vi } from "vitest"

import { isMfaExemptPlatformRole } from "./mfa-requirement"

vi.mock("@repo/db/client", () => ({ createDBClient: vi.fn() }))

describe("isMfaExemptPlatformRole", () => {
	it("never exempts the Operations Admin (T-008 §4A)", () => {
		expect(isMfaExemptPlatformRole("maxwell")).toBe(false)
	})

	it("keeps the shipped exemptions", () => {
		for (const role of ["secretary", "super_admin", "admin", "sub_org_admin"]) {
			expect(isMfaExemptPlatformRole(role)).toBe(true)
		}
		expect(isMfaExemptPlatformRole(null)).toBe(false)
		expect(isMfaExemptPlatformRole("enp")).toBe(false)
	})
})
