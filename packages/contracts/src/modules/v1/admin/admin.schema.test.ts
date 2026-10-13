import { describe, expect, it } from "vitest"

import { TicketAnalyticsInputSchema } from "../tickets/tickets.schema.js"
import {
	AdminListTicketsInputSchema,
	AdminListTicketsResultSchema,
	AdminListUsersResultSchema,
	AdminMarkTicketViewedSchema,
	AdminSubOrgUpdateSchema,
	AdminTicketAnalyticsResultSchema,
	AdminTicketSchema,
	AdminUserSchema,
} from "./admin.schema.js"

describe("AdminUserSchema", () => {
	it("accepts ENP certificate identifiers and linked certificate files", () => {
		const parsed = AdminUserSchema.parse({
			id: "user-1",
			email: "enp@example.com",
			name: "ENP User",
			phone: "+639171234567",
			role: "enp",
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
			accountTier: "normal",
			complianceAuditAccess: false,
			identityStatus: "unverified",
			certificateStatus: "none",
			isActive: true,
			createdAt: "2026-07-14T00:00:00.000Z",
		})

		expect(parsed.phone).toBeNull()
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

it("parses admin ticket read metadata", () => {
	const result = AdminTicketSchema.safeParse({
		id: 8,
		ticketCode: "ACCT-8-TICKET",
		category: "account",
		name: "Grace Hopper",
		email: "grace@example.test",
		subject: "Account issue",
		priority: "high",
		concern: "I cannot see my document.",
		status: "received",
		authorId: "user_8",
		firstViewedAt: "2026-09-03T02:00:00.000Z",
		firstViewedByUserId: "admin_1",
		isUnread: false,
		createdAt: "2026-09-03T01:00:00.000Z",
		updatedAt: "2026-09-03T01:00:00.000Z",
	})

	expect(result.success).toBe(true)
	if (result.success) {
		expect(result.data.ticketCode).toBe("ACCT-8-TICKET")
		expect(result.data.category).toBe("account")
	}
})

it("parses ticket read status filter", () => {
	const result = AdminListTicketsInputSchema.parse({ readStatus: "unread" })

	expect(result.readStatus).toBe("unread")
})

it("parses an admin ticket category filter", () => {
	const result = AdminListTicketsInputSchema.parse({ category: "document" })

	expect(result.category).toBe("document")
})

it("parses an admin ticket status group filter", () => {
	expect(AdminListTicketsInputSchema.parse({ statusGroup: "active" }).statusGroup).toBe("active")
	expect(AdminListTicketsInputSchema.parse({ statusGroup: "history" }).statusGroup).toBe("history")
})

it("parses admin ticket status counts", () => {
	const result = AdminListTicketsResultSchema.parse({
		items: [],
		total: 10,
		statusCounts: { received: 4, inProgress: 3, resolved: 2, closed: 1 },
	})

	expect(result.statusCounts).toEqual({ received: 4, inProgress: 3, resolved: 2, closed: 1 })
})

it("parses mark ticket viewed input", () => {
	expect(AdminMarkTicketViewedSchema.parse({ id: 8 })).toEqual({ id: 8 })
})

it("parses superadmin ticket operational analytics", () => {
	const input = TicketAnalyticsInputSchema.parse({
		from: "2026-09-01",
		to: "2026-09-03",
		category: "technical",
	})
	const result = AdminTicketAnalyticsResultSchema.parse({
		range: input,
		totals: { submitted: 4, unread: 1, open: 1, inProgress: 1, resolved: 1, closed: 1 },
		timing: {
			responseRate: 75,
			averageFirstResponseMinutes: 42.5,
			averageResolutionMinutes: null,
		},
		categoryBreakdown: [{ key: "technical", count: 4 }],
		statusBreakdown: [{ key: "resolved", count: 1 }],
		trend: [{ date: "2026-09-01", submitted: 2, resolved: 1 }],
	})

	expect(result.timing.averageResolutionMinutes).toBeNull()
})
