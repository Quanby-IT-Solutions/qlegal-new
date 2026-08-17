import { describe, expect, it } from "vitest"

import { AdminSubOrgUpdateSchema, AdminUserSchema } from "./admin.schema.js"

describe("AdminUserSchema", () => {
	it("accepts ENP certificate identifiers and linked certificate files", () => {
		const parsed = AdminUserSchema.parse({
			id: "user-1",
			email: "enp@example.com",
			name: "ENP User",
			phone: "+639171234567",
			role: "enp",
			complianceAuditAccess: false,
			identityStatus: "verified",
			certificateStatus: "active",
			certificateId: "QL-ENP-123456",
			certificateFileObjectId: "file-qlearn-cert",
			isActive: true,
			createdAt: "2026-07-14T00:00:00.000Z",
		})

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
			complianceAuditAccess: false,
			identityStatus: "unverified",
			certificateStatus: "none",
			isActive: true,
			createdAt: "2026-07-14T00:00:00.000Z",
		})

		expect(parsed.phone).toBeNull()
	})
})

describe("AdminSubOrgUpdateSchema", () => {
	it("accepts hex branding colors and a logo file id", () => {
		const parsed = AdminSubOrgUpdateSchema.parse({
			id: "firm-1",
			primaryColor: "#8B30EC",
			accentColor: "#E22C9A",
			logoFileObjectId: "file-logo-1",
		})
		expect(parsed.primaryColor).toBe("#8B30EC")
		expect(parsed.logoFileObjectId).toBe("file-logo-1")
	})

	it("rejects invalid hex colors", () => {
		expect(
			AdminSubOrgUpdateSchema.safeParse({ id: "firm-1", primaryColor: "purple" }).success
		).toBe(false)
		expect(
			AdminSubOrgUpdateSchema.safeParse({ id: "firm-1", accentColor: "#fff" }).success
		).toBe(false)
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

