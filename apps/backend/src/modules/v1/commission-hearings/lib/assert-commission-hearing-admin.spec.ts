import { ORPCError } from "@orpc/server"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { assertCommissionHearingAdminRole } from "./assert-commission-hearing-admin"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

function createCtx(role: QlegalSessionContext["role"]): QlegalSessionContext {
	return {
		userId: "user-1",
		sessionId: "session-1",
		role,
		subOrgIds: [],
		complianceAuditAccess: false,
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
	}
}

describe("assertCommissionHearingAdminRole", () => {
	it.each(["admin", "super_admin", "sub_org_admin"] as const)("allows %s", role => {
		expect(() => assertCommissionHearingAdminRole(createCtx(role))).not.toThrow()
	})

	it.each(["enp", "client", "none"] as const)("rejects %s", role => {
		expect(() => assertCommissionHearingAdminRole(createCtx(role))).toThrow(ORPCError)
		try {
			assertCommissionHearingAdminRole(createCtx(role))
		} catch (error) {
			expect(error).toMatchObject({
				code: "FORBIDDEN",
				message: "Admin access required",
			})
		}
	})
})
