import { describe, expect, it } from "vitest"

import {
	AdminSaveManualIdentityInputSchema,
	manilaTodayYmd,
	MANUAL_ID_ISSUING_AUTHORITY,
	MANUAL_ID_TYPE_LABELS,
} from "./admin-manual-identity.schema.js"

const base = {
	userId: "u1",
	idType: "Philippine Postal ID",
	idNumber: "PRN 1234 5678",
	dateOfIssue: "2024-01-15",
	placeOfIssue: "PHLPost Legazpi",
	expiryKind: "none",
	reason: "ID type not supported by HyperVerge",
	frontFileObjectId: "fo_front",
} as const

describe("AdminSaveManualIdentityInputSchema", () => {
	it("accepts a no-expiry ID and defaults skipLiveness on", () => {
		const parsed = AdminSaveManualIdentityInputSchema.parse(base)
		expect(parsed.skipLiveness).toBe(true)
		expect(parsed.backFileObjectId).toBeUndefined()
	})

	it("requires a free-text name for Other", () => {
		const r = AdminSaveManualIdentityInputSchema.safeParse({ ...base, idType: "other" })
		expect(r.success).toBe(false)
		expect(r.error?.issues.map(i => i.path.join("."))).toContain("idTypeOther")
		expect(
			AdminSaveManualIdentityInputSchema.safeParse({
				...base,
				idType: "other",
				idTypeOther: "Barangay ID",
			}).success
		).toBe(true)
	})

	it("requires a future expiry after the issue date when dated", () => {
		const missing = AdminSaveManualIdentityInputSchema.safeParse({ ...base, expiryKind: "dated" })
		expect(missing.success).toBe(false)
		const past = AdminSaveManualIdentityInputSchema.safeParse({
			...base,
			expiryKind: "dated",
			validUntil: "2020-01-01",
		})
		expect(past.success).toBe(false)
		const ok = AdminSaveManualIdentityInputSchema.safeParse({
			...base,
			expiryKind: "dated",
			validUntil: "2099-12-31",
		})
		expect(ok.success).toBe(true)
	})

	it("rejects invalid or future issue dates and identical front/back", () => {
		expect(
			AdminSaveManualIdentityInputSchema.safeParse({ ...base, dateOfIssue: "2024-02-30" }).success
		).toBe(false)
		expect(
			AdminSaveManualIdentityInputSchema.safeParse({ ...base, dateOfIssue: "2099-01-01" }).success
		).toBe(false)
		expect(
			AdminSaveManualIdentityInputSchema.safeParse({ ...base, backFileObjectId: "fo_front" })
				.success
		).toBe(false)
	})

	it("rejects blank required fields", () => {
		expect(AdminSaveManualIdentityInputSchema.safeParse({ ...base, idNumber: "  " }).success).toBe(
			false
		)
		expect(
			AdminSaveManualIdentityInputSchema.safeParse({ ...base, placeOfIssue: "" }).success
		).toBe(false)
		expect(
			AdminSaveManualIdentityInputSchema.safeParse({ ...base, frontFileObjectId: "" }).success
		).toBe(false)
	})
})

describe("manual ID constants", () => {
	it("has an issuing authority for every listed type except Foreign Passport", () => {
		for (const label of MANUAL_ID_TYPE_LABELS) {
			if (label === "Foreign Passport") continue
			expect(MANUAL_ID_ISSUING_AUTHORITY[label]).toBeTruthy()
		}
	})

	it("computes Manila today", () => {
		expect(manilaTodayYmd(new Date("2026-12-07T17:00:00.000Z"))).toBe("2026-12-08")
		expect(manilaTodayYmd(new Date("2026-12-07T15:59:00.000Z"))).toBe("2026-12-07")
	})
})
