import type { clientProfiles, enpProfiles } from "@repo/db/schema"

import { effectiveAppRole, qlegalRoleFromProfiles } from "./effective-app-role"

type EnpRow = typeof enpProfiles.$inferSelect
type ClientRow = typeof clientProfiles.$inferSelect
type PlatformRole =
	| "none"
	| "admin"
	| "super_admin"
	| "sub_org_admin"
	| "secretary"
	| "warehouse"
	| "accounting"
	| "sales"

function createEnp(overrides?: Partial<EnpRow>): EnpRow {
	return {
		userId: "enp-1",
		subOrgId: "sub-1",
		prefix: null,
		firstName: "Ada",
		lastName: "Lovelace",
		suffix: null,
		phoneE164: "+639171234567",
		rollNo: null,
		rollDate: null,
		npnCommissionNo: null,
		commissionValidUntil: null,
		commissionExpiryNoticeDismissals: [],
		commissionExpiryNoticeSnoozeUntil: null,
		scCommissionStatus: null,
		scCommissionStatusSyncedAt: null,
		scCommissionStatusAdminOverride: false,
		ptrNo: null,
		ptrLocation: null,
		ptrDate: null,
		ibpNo: null,
		ibpDate: null,
		mcleNo: null,
		mclePeriod: null,
		mcleDate: null,
		notaryAddress: null,
		homeStreet: null,
		barangay: null,
		cityProvince: null,
		identityStatus: "verified",
		identityVerifiedAt: null,
		identityLastExpiredAt: null,
		governmentIdValidUntil: null,
		governmentIdType: null,
		governmentIdExpiryKind: "unknown",
		governmentIdExpiryNoticeDismissals: [],
		governmentIdExpiryNoticeSnoozeUntil: null,
		latestHypervergeTxnId: null,
		certificateStatus: "certified",
		certificateId: null,
		certificateFileObjectId: null,
		commissionCertificateStatus: "approved",
		courseCompletedAt: new Date("2026-01-15T00:00:00.000Z"),
		createdAt: new Date("2026-01-01T00:00:00.000Z"),
		updatedAt: new Date("2026-01-01T00:00:00.000Z"),
		...overrides,
	} as EnpRow
}

function createClient(overrides?: Partial<ClientRow>): ClientRow {
	return {
		userId: "client-1",
		subOrgId: null,
		firstName: "Client",
		lastName: "User",
		phoneE164: null,
		homeStreet: null,
		organization: null,
		position: null,
		identityStatus: "verified",
		identityVerifiedAt: null,
		identityLastExpiredAt: null,
		governmentIdValidUntil: null,
		governmentIdType: null,
		governmentIdExpiryKind: "unknown",
		governmentIdExpiryNoticeDismissals: [],
		governmentIdExpiryNoticeSnoozeUntil: null,
		latestHypervergeTxnId: null,
		kycSkippedAt: null,
		retakeCount: 0,
		appointmentCancellationCount: 0,
		createdAt: new Date("2026-01-01T00:00:00.000Z"),
		updatedAt: new Date("2026-01-01T00:00:00.000Z"),
		...overrides,
	} as ClientRow
}

function incompleteEnp(overrides?: Partial<EnpRow>): EnpRow {
	return createEnp({
		courseCompletedAt: null,
		certificateStatus: "none",
		commissionCertificateStatus: "none",
		...overrides,
	})
}

describe("effectiveAppRole", () => {
	const previousLms = process.env.LMS_INTEGRATION_BASE_URL

	beforeEach(() => {
		delete process.env.LMS_INTEGRATION_BASE_URL
	})

	afterAll(() => {
		if (previousLms === undefined) {
			delete process.env.LMS_INTEGRATION_BASE_URL
		} else {
			process.env.LMS_INTEGRATION_BASE_URL = previousLms
		}
	})

	it.each([
		["super_admin", "super_admin"],
		["admin", "admin"],
		["sub_org_admin", "sub_org_admin"],
		["secretary", "secretary"],
		["warehouse", "warehouse"],
		["accounting", "accounting"],
		["sales", "sales"],
	] as const)("returns platform role %s over profiles", (platformRole, expected) => {
		expect(effectiveAppRole(platformRole, createEnp(), createClient())).toBe(expected)
	})

	it("returns enp when the commission certificate is approved", () => {
		expect(effectiveAppRole("none", createEnp(), createClient())).toBe("enp")
		expect(effectiveAppRole("none", createEnp(), undefined)).toBe("enp")
	})

	it("returns enp for course-completed lawyers before commission approval", () => {
		expect(
			effectiveAppRole(
				"none",
				createEnp({ certificateStatus: "none", commissionCertificateStatus: "none" }),
				createClient()
			)
		).toBe("enp")
	})

	it("returns enp for course-certified profiles without an approved commission certificate", () => {
		expect(
			effectiveAppRole(
				"none",
				createEnp({ certificateStatus: "certified", commissionCertificateStatus: "none" }),
				createClient()
			)
		).toBe("enp")
	})

	it("keeps client when enp profile exists but onboarding is incomplete", () => {
		expect(effectiveAppRole("none", incompleteEnp(), createClient())).toBe("client")
	})

	it("returns enp when the commission certificate is approved, even if practice details are unfinished", () => {
		expect(
			effectiveAppRole(
				"none",
				incompleteEnp({
					firstName: "",
					lastName: "",
					phoneE164: null,
					commissionCertificateStatus: "approved",
				}),
				createClient()
			)
		).toBe("enp")
	})

	it("returns client when only a client profile exists", () => {
		expect(effectiveAppRole("none", undefined, createClient())).toBe("client")
	})

	it("returns client when neither profile grants an ENP role", () => {
		expect(effectiveAppRole("none", undefined, undefined)).toBe("client")
		expect(effectiveAppRole("none", incompleteEnp(), undefined)).toBe("client")
	})

	it("grants ENP role from LMS course completion without commission certificate approval", () => {
		process.env.LMS_INTEGRATION_BASE_URL = "https://lms.example"
		expect(
			effectiveAppRole(
				"none",
				createEnp({
					certificateStatus: "none",
					commissionCertificateStatus: "none",
					courseCompletedAt: new Date(),
				}),
				undefined
			)
		).toBe("enp")
	})
})

describe("qlegalRoleFromProfiles", () => {
	const previousLms = process.env.LMS_INTEGRATION_BASE_URL

	beforeEach(() => {
		delete process.env.LMS_INTEGRATION_BASE_URL
	})

	afterAll(() => {
		if (previousLms === undefined) {
			delete process.env.LMS_INTEGRATION_BASE_URL
		} else {
			process.env.LMS_INTEGRATION_BASE_URL = previousLms
		}
	})

	it.each([
		["super_admin", "super_admin"],
		["admin", "admin"],
		["sub_org_admin", "sub_org_admin"],
		["secretary", "secretary"],
		["warehouse", "warehouse"],
		["accounting", "accounting"],
		["sales", "sales"],
	] as const)("maps platform role %s", (platformRole: PlatformRole, expected) => {
		expect(qlegalRoleFromProfiles(platformRole, undefined, undefined)).toBe(expected)
	})

	it("maps completed ENP onboarding to enp", () => {
		expect(qlegalRoleFromProfiles("none", createEnp(), createClient())).toBe("enp")
	})

	it("maps course-completed lawyers to enp before commission approval", () => {
		expect(
			qlegalRoleFromProfiles(
				"none",
				createEnp({ commissionCertificateStatus: "none" }),
				createClient()
			)
		).toBe("enp")
	})

	it("maps client profile to client when ENP onboarding is incomplete", () => {
		expect(qlegalRoleFromProfiles("none", incompleteEnp(), createClient())).toBe("client")
	})

	it("returns none when no client profile and ENP is not complete", () => {
		expect(qlegalRoleFromProfiles("none", undefined, undefined)).toBe("none")
		expect(qlegalRoleFromProfiles("none", incompleteEnp(), undefined)).toBe("none")
	})
})
