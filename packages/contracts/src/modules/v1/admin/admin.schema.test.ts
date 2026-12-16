import { describe, expect, it } from "vitest"

import {
	AdminDashboardStatsSchema,
	AdminGrantQreditsToEnpInputSchema,
	AdminListUsersInputSchema,
	AdminListUsersResultSchema,
	AdminSubOrgUpdateSchema,
	AdminUserSchema,
} from "./admin.schema.js"

describe("AdminGrantQreditsToEnpInputSchema", () => {
	it("accepts the frontend payload without an optional reason", () => {
		expect(
			AdminGrantQreditsToEnpInputSchema.parse({ enpUserId: "enp-1", tokens: 5 })
		).toMatchObject({ enpUserId: "enp-1", tokens: 5 })
	})

	it("rejects non-positive or excessive grants", () => {
		expect(
			AdminGrantQreditsToEnpInputSchema.safeParse({ enpUserId: "enp-1", tokens: 0 }).success
		).toBe(false)
		expect(
			AdminGrantQreditsToEnpInputSchema.safeParse({ enpUserId: "enp-1", tokens: 100_001 }).success
		).toBe(false)
	})
})

describe("AdminUserSchema", () => {
	it("accepts ENP certificate identifiers and linked certificate files", () => {
		const parsed = AdminUserSchema.parse({
			id: "user-1",
			email: "enp@example.com",
			name: "ENP User",
			phone: "+639171234567",
			role: "enp",
			roleLabel: "ENP",
			accountTier: "normal",
			complianceAuditAccess: false,
			identityStatus: "verified",
			certificateStatus: "active",
			certificateId: "QL-ENP-123456",
			certificateFileObjectId: "file-qlearn-cert",
			isActive: true,
			createdAt: "2026-07-14T00:00:00.000Z",
		})

		expect(parsed.accountTier).toBe("normal")
		expect(parsed.certificateId).toBe("QL-ENP-123456")
		expect(parsed.certificateFileObjectId).toBe("file-qlearn-cert")
		expect(parsed.phone).toBe("+639171234567")
	})

	it("allows null phone when the user has not set one", () => {
		const parsed = AdminUserSchema.parse({
			id: "user-2",
			email: "client@example.com",
			name: "Client User",
			phone: null,
			role: "client",
			roleLabel: "Client",
			accountTier: "normal",
			complianceAuditAccess: false,
			identityStatus: "unverified",
			certificateStatus: "none",
			isActive: true,
			createdAt: "2026-07-14T00:00:00.000Z",
		})

		expect(parsed.phone).toBeNull()
	})

	it("requires the display roleLabel next to the raw role (T-008 §3.4)", () => {
		const { success } = AdminUserSchema.safeParse({
			id: "user-3",
			email: "client@example.com",
			name: "Client User",
			phone: null,
			role: "client",
			accountTier: "normal",
			complianceAuditAccess: false,
			identityStatus: "unverified",
			certificateStatus: "none",
			isActive: true,
			createdAt: "2026-07-14T00:00:00.000Z",
		})
		expect(success).toBe(false)
	})
})

describe("AdminListUsersInputSchema accountStatus", () => {
	it("omits accountStatus and keeps the includeDeleted default", () => {
		const parsed = AdminListUsersInputSchema.parse({})
		expect(parsed.accountStatus).toBeUndefined()
		expect(Object.hasOwn(parsed, "accountStatus")).toBe(false)
		expect(parsed.includeDeleted).toBe(false)
	})

	it("accepts the three query-string values and lets accountStatus stand beside includeDeleted", () => {
		expect(AdminListUsersInputSchema.parse({ accountStatus: "active" }).accountStatus).toBe(
			"active"
		)
		expect(AdminListUsersInputSchema.parse({ accountStatus: "deactivated" }).accountStatus).toBe(
			"deactivated"
		)
		expect(
			AdminListUsersInputSchema.parse({ accountStatus: "all", includeDeleted: "true" })
		).toMatchObject({ accountStatus: "all", includeDeleted: true })
		expect(AdminListUsersInputSchema.safeParse({ accountStatus: "paused" }).success).toBe(false)
	})
})

describe("AdminListUsersResultSchema", () => {
	it("accepts paginated users with aggregate summary counts", () => {
		const parsed = AdminListUsersResultSchema.parse({
			items: [
				{
					id: "user-1",
					email: "enp@example.com",
					name: "ENP User",
					phone: "+639171234567",
					role: "enp",
					roleLabel: "ENP",
					accountTier: "normal",
					complianceAuditAccess: false,
					identityStatus: "verified",
					certificateStatus: "active",
					certificateId: "QL-ENP-123456",
					isActive: true,
					createdAt: "2026-07-14T00:00:00.000Z",
				},
			],
			total: 42,
			page: 2,
			limit: 10,
			summary: {
				total: 42,
				active: 39,
				deactivated: 3,
				enps: 12,
				clients: 20,
				qlearnCertificates: 8,
				issuedToday: 1,
				certificateIssuanceDaily: [{ date: "2026-08-25", label: "Aug 25", count: 1 }],
			},
		})

		expect(parsed.items).toHaveLength(1)
		expect(parsed.total).toBe(42)
		expect(parsed.summary.enps).toBe(12)
	})
})

describe("AdminDashboardStatsSchema", () => {
	const stats = {
		totalUsers: 1,
		activeUsers: 1,
		totalEnps: 0,
		totalClients: 1,
		pendingVerifications: 0,
		activeSubOrgs: 1,
		totalPayments: 0,
		revenueThisMonth: 0,
		revenuePaid: 0,
		revenuePending: 0,
		failedSyncs: 0,
		kyc: {
			inProgress: 2,
			startedLast7Days: 1,
			startedOlder: 1,
			approved: 4,
			autoDeclined: 1,
			manuallyApproved: 3,
			manuallyDeclined: 1,
		},
	}

	it("requires KYC totals on the admin dashboard", () => {
		expect(AdminDashboardStatsSchema.parse(stats).kyc).toEqual(stats.kyc)
	})

	it("rejects a dashboard payload without KYC totals", () => {
		expect(AdminDashboardStatsSchema.safeParse({ ...stats, kyc: undefined }).success).toBe(false)
	})
})

describe("AdminListUsersInputSchema", () => {
	it("accepts an explicit deactivated-account filter", () => {
		expect(AdminListUsersInputSchema.parse({ accountStatus: "deactivated" })).toMatchObject({
			accountStatus: "deactivated",
		})
	})
})

describe("AdminSubOrgUpdateSchema", () => {
	it("accepts hex branding colors and a logo file id", () => {
		const parsed = AdminSubOrgUpdateSchema.parse({
			id: "firm-1",
			primaryColor: "#8B30EC",
			accentColor: "#E22C9A",
			logoFileObjectId: "file-logo-1",
			dashboardHeadline: "Welcome to Santos Law",
			dashboardTagline: "Your firm portal for notarization.",
		})
		expect(parsed.primaryColor).toBe("#8B30EC")
		expect(parsed.logoFileObjectId).toBe("file-logo-1")
		expect(parsed.dashboardHeadline).toBe("Welcome to Santos Law")
		expect(parsed.dashboardTagline).toBe("Your firm portal for notarization.")
	})

	it("rejects invalid hex colors", () => {
		expect(
			AdminSubOrgUpdateSchema.safeParse({ id: "firm-1", primaryColor: "purple" }).success
		).toBe(false)
		expect(AdminSubOrgUpdateSchema.safeParse({ id: "firm-1", accentColor: "#fff" }).success).toBe(
			false
		)
	})

	it("allows clearing branding with nulls", () => {
		const parsed = AdminSubOrgUpdateSchema.parse({
			id: "firm-1",
			primaryColor: null,
			accentColor: null,
			logoFileObjectId: null,
		})
		expect(parsed.primaryColor).toBeNull()
		expect(parsed.logoFileObjectId).toBeNull()
	})
})
