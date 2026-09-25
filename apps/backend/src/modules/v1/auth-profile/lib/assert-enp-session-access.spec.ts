import { ORPCError } from "@orpc/server"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { assertEnpSessionAccess } from "./assert-enp-session-access"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

jest.mock("@repo/db/schema", () => ({
	enpProfiles: { userId: "userId" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("drizzle-orm", () => ({
	eq: jest.fn((...args: unknown[]) => args),
}))

function createCtx(overrides?: Partial<QlegalSessionContext>): QlegalSessionContext {
	return {
		userId: "user-1",
		sessionId: "session-1",
		role: "client",
		subOrgIds: [],
		complianceAuditAccess: false,
		activeContext: "personal",
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
		...overrides,
	}
}

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValue({ from })
}

describe("assertEnpSessionAccess", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("throws UNAUTHORIZED when session context is missing", async () => {
		await expect(assertEnpSessionAccess(null)).rejects.toBeInstanceOf(ORPCError)
		await expect(assertEnpSessionAccess(null)).rejects.toMatchObject({
			code: "UNAUTHORIZED",
			message: "Authentication required",
		})
		expect(db.select).not.toHaveBeenCalled()
	})

	it("throws UNAUTHORIZED when userId is empty", async () => {
		await expect(assertEnpSessionAccess(createCtx({ userId: "" }))).rejects.toMatchObject({
			code: "UNAUTHORIZED",
			message: "Authentication required",
		})
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns context immediately when role is already enp", async () => {
		const ctx = createCtx({ role: "enp" })
		await expect(assertEnpSessionAccess(ctx)).resolves.toBe(ctx)
		expect(db.select).not.toHaveBeenCalled()
	})

	it("allows non-enp roles when an enp_profiles row exists", async () => {
		const ctx = createCtx({ role: "client" })
		mockSelectLimit([{ userId: ctx.userId }])

		await expect(assertEnpSessionAccess(ctx)).resolves.toBe(ctx)
		expect(db.select).toHaveBeenCalled()
	})

	it("allows role none when an enp_profiles row exists", async () => {
		const ctx = createCtx({ role: "none" })
		mockSelectLimit([{ userId: ctx.userId }])

		await expect(assertEnpSessionAccess(ctx)).resolves.toBe(ctx)
	})

	it("throws FORBIDDEN when role is not enp and no enp profile exists", async () => {
		mockSelectLimit([])

		await expect(assertEnpSessionAccess(createCtx({ role: "client" }))).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Only ENPs can use QuickSign",
		})
	})
})
