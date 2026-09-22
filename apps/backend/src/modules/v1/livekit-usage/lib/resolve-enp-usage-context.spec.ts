import { ORPCError } from "@orpc/server"
import type { UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { isAdminRole, resolveEnpUsageContext } from "./resolve-enp-usage-context"

jest.mock("@repo/db/schema", () => ({
	enpProfiles: { userId: "enp_profiles.user_id" },
}))

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(_code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
		}
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

describe("resolveEnpUsageContext", () => {
	const req = {} as Request

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns qlegal context when role is enp", async () => {
		const qlegal: QlegalSessionContext = {
			userId: "enp-1",
			sessionId: "s1",
			role: "enp",
			subOrgIds: ["sub-1"],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}
		const session = { user: { id: "enp-1" } } as UserSession

		await expect(resolveEnpUsageContext(session, { qlegal }, req)).resolves.toEqual(qlegal)
	})

	it("falls back to enp_profiles when session role is none", async () => {
		const limit = jest.fn().mockResolvedValue([{ userId: "enp-1" }])
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		;(db.select as jest.Mock).mockReturnValue({ from })

		const session = { user: { id: "enp-1" } } as UserSession
		const result = await resolveEnpUsageContext(session, { qlegal: null }, req)

		expect(result.role).toBe("enp")
		expect(result.userId).toBe("enp-1")
	})

	it("rejects clients", async () => {
		const session = { user: { id: "client-1" } } as UserSession
		const qlegal: QlegalSessionContext = {
			userId: "client-1",
			sessionId: "s1",
			role: "client",
			subOrgIds: [],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}

		await expect(resolveEnpUsageContext(session, { qlegal }, req)).rejects.toBeInstanceOf(ORPCError)
	})
})

describe("isAdminRole", () => {
	it("detects admin roles", () => {
		expect(isAdminRole("admin")).toBe(true)
		expect(isAdminRole("super_admin")).toBe(true)
		expect(isAdminRole("enp")).toBe(false)
	})
})
