import { db } from "@/common/database/database.client"

import {
	evaluateEnterprisePairing,
	evaluateFirmPairing,
	firmLogoUrl,
	hasActiveEnterpriseIntakeEngagement,
	pickDirectoryViewerFirmId,
	pruneEnterprisePool,
} from "./firm-scope"

jest.mock("@/common/session/resolve-user-workspace", () => ({
	resolveUserWorkspace: jest.fn().mockResolvedValue({
		activeContext: "personal" as const,
		activeSubOrgId: "personal-1",
		personalSubOrgId: "personal-1",
		firmSubOrgId: "firm-1",
		availableContexts: {
			personal: true,
			firm: { subOrgId: "firm-1", name: "Acme" },
		},
	}),
	effectiveFirmIdForWorkspace: jest.fn().mockReturnValue(null),
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

const dbMock = db as unknown as { select: jest.Mock }

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	dbMock.select.mockReturnValue({ from })
	return { limit, where, from }
}

describe("evaluateFirmPairing", () => {
	it("allows independent client and independent ENP", () => {
		expect(evaluateFirmPairing(null, null)).toBe("ok")
	})

	it("allows the same firm on both sides", () => {
		expect(evaluateFirmPairing("firm-1", "firm-1")).toBe("ok")
	})

	it("rejects a firm ENP with an outsider client", () => {
		expect(evaluateFirmPairing(null, "firm-1")).toBe("mismatch")
	})

	it("rejects a firm client with an independent ENP", () => {
		expect(evaluateFirmPairing("firm-1", null)).toBe("mismatch")
	})

	it("rejects two different firms", () => {
		expect(evaluateFirmPairing("firm-1", "firm-2")).toBe("mismatch")
	})
})

describe("evaluateEnterprisePairing (T-014)", () => {
	const pool = ["company", "dept", "subdept"]
	it("same firm", () => {
		expect(evaluateEnterprisePairing("company", "company", pool)).toBe("same_firm")
	})
	it("descendant firm in the pool", () => {
		expect(evaluateEnterprisePairing("company", "dept", pool)).toBe("enterprise_pool")
		expect(evaluateEnterprisePairing("company", "subdept", pool)).toBe("enterprise_pool")
	})
	it("ancestor is refused (down only)", () => {
		expect(evaluateEnterprisePairing("dept", "company", ["dept", "subdept"])).toBe("mismatch")
	})
	it("sibling is refused", () => {
		expect(evaluateEnterprisePairing("dept", "dept-2", ["dept"])).toBe("mismatch")
	})
	it("independent pair", () => {
		expect(evaluateEnterprisePairing(null, null, [])).toBe("independent")
	})
	it("firm client and independent ENP do not pair", () => {
		expect(evaluateEnterprisePairing("company", null, pool)).toBe("mismatch")
		expect(evaluateEnterprisePairing(null, "dept", pool)).toBe("mismatch")
	})
})

describe("pruneEnterprisePool (T-014)", () => {
	const root = { id: "c", path: "/c", status: "active" }
	it("includes self and active descendants", () => {
		expect(
			pruneEnterprisePool(root, [
				{ id: "d", path: "/c/d", status: "active" },
				{ id: "e", path: "/c/d/e", status: "active" },
			])
		).toEqual(["c", "d", "e"])
	})
	it("prunes suspended/archived nodes and everything under them", () => {
		expect(
			pruneEnterprisePool(root, [
				{ id: "d", path: "/c/d", status: "suspended" },
				{ id: "e", path: "/c/d/e", status: "active" },
				{ id: "f", path: "/c/f", status: "archived" },
				{ id: "g", path: "/c/g", status: "active" },
			])
		).toEqual(["c", "g"])
	})
	it("ignores rows outside the subtree", () => {
		expect(pruneEnterprisePool(root, [{ id: "x", path: "/cx/y", status: "active" }])).toEqual(["c"])
	})
	it("a suspended root keeps only itself", () => {
		expect(
			pruneEnterprisePool({ ...root, status: "suspended" }, [
				{ id: "d", path: "/c/d", status: "active" },
			])
		).toEqual(["c"])
	})
})

describe("firmLogoUrl", () => {
	it("returns a public org-logos path", () => {
		expect(firmLogoUrl("file-1")).toBe("/v1/org-logos/file-1")
		expect(firmLogoUrl("  ")).toBeNull()
		expect(firmLogoUrl(null)).toBeNull()
	})
})

describe("pickDirectoryViewerFirmId", () => {
	it("prefers the client's firm over ENP or owned-firm membership", () => {
		expect(pickDirectoryViewerFirmId("client-firm", "enp-firm", "owned-firm")).toBe("client-firm")
		expect(pickDirectoryViewerFirmId(null, "enp-firm", "owned-firm")).toBe("enp-firm")
		expect(pickDirectoryViewerFirmId(null, null, "owned-firm")).toBe("owned-firm")
		expect(pickDirectoryViewerFirmId(null, null, null)).toBeNull()
	})
})

describe("hasActiveEnterpriseIntakeEngagement", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns true when an active intake submission links client and ENP", async () => {
		mockSelectLimit([{ id: "sub-1" }])
		await expect(hasActiveEnterpriseIntakeEngagement("client-1", "enp-1")).resolves.toBe(true)
	})

	it("returns false when no intake submission exists", async () => {
		mockSelectLimit([])
		await expect(hasActiveEnterpriseIntakeEngagement("client-1", "enp-1")).resolves.toBe(false)
	})
})

describe("assertSameFirmOrIndependent", () => {
	const workspaceMock = jest.requireMock("@/common/session/resolve-user-workspace") as {
		effectiveFirmIdForWorkspace: jest.Mock
		resolveUserWorkspace: jest.Mock
	}

	beforeEach(() => {
		jest.clearAllMocks()
		workspaceMock.effectiveFirmIdForWorkspace.mockReturnValue(null)
		workspaceMock.resolveUserWorkspace.mockResolvedValue({
			activeContext: "personal" as const,
			activeSubOrgId: "personal-1",
			personalSubOrgId: "personal-1",
			firmSubOrgId: "firm-1",
			availableContexts: {
				personal: true,
				firm: { subOrgId: "firm-1", name: "Acme" },
			},
		})
	})

	function mockDbSelectSequence(responses: unknown[][]) {
		let call = 0
		dbMock.select.mockImplementation(() => {
			const rows = responses[Math.min(call, responses.length - 1)] ?? []
			call += 1
			const limit = jest.fn().mockResolvedValue(rows)
			const where = jest.fn().mockReturnValue({ limit })
			const innerJoin = jest.fn().mockReturnValue({ where })
			const leftJoin = jest.fn().mockReturnValue({ where })
			const from = jest.fn().mockReturnValue({ where, innerJoin, leftJoin })
			return { from }
		})
	}

	it("allows personal job workspace with firm-member ENP and personal client", async () => {
		// 1) firmSubOrgIdForEnpUser profile  2) firm membership check  3) job workspace kind
		mockDbSelectSequence([
			[{ subOrgId: "personal-enp", firmSubOrgId: "firm-1", kind: "personal", deletedAt: null }],
			[{ kind: "firm", deletedAt: null }],
			[{ kind: "personal", deletedAt: null }],
		])

		const { assertSameFirmOrIndependent } = await import("./firm-scope")
		await expect(
			assertSameFirmOrIndependent("client-1", "enp-1", {
				clientActiveContext: "personal",
				jobWorkspaceSubOrgId: "personal-client-ws",
			})
		).resolves.toBe("independent")
	})

	it("allows personal clientActiveContext booking without job workspace (independent ENP)", async () => {
		mockDbSelectSequence([
			[{ subOrgId: "personal-enp", firmSubOrgId: "firm-1", kind: "personal", deletedAt: null }],
			[{ kind: "firm", deletedAt: null }],
		])

		const { assertSameFirmOrIndependent } = await import("./firm-scope")
		await expect(
			assertSameFirmOrIndependent("client-1", "enp-1", { clientActiveContext: "personal" })
		).resolves.toBe("independent")
	})

	it("rejects firm job workspace when personal client has no firm membership", async () => {
		mockDbSelectSequence([
			[{ subOrgId: "personal-enp", firmSubOrgId: "firm-1", kind: "personal", deletedAt: null }],
			[{ kind: "firm", deletedAt: null }],
			[{ kind: "firm", deletedAt: null }],
			[], // no enterprise intake
		])

		const { assertSameFirmOrIndependent } = await import("./firm-scope")
		await expect(
			assertSameFirmOrIndependent("client-1", "enp-1", {
				clientActiveContext: "personal",
				jobWorkspaceSubOrgId: "firm-1",
			})
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: expect.stringContaining("limited to the firm's notaries"),
		})
	})

	it("allows same-firm job when client is in firm workspace", async () => {
		workspaceMock.effectiveFirmIdForWorkspace.mockReturnValue("firm-1")
		workspaceMock.resolveUserWorkspace.mockResolvedValue({
			activeContext: "firm" as const,
			activeSubOrgId: "firm-1",
			personalSubOrgId: "personal-1",
			firmSubOrgId: "firm-1",
			availableContexts: {
				personal: true,
				firm: { subOrgId: "firm-1", name: "Acme" },
			},
		})

		mockDbSelectSequence([
			[{ subOrgId: "personal-enp", firmSubOrgId: "firm-1", kind: "personal", deletedAt: null }],
			[{ kind: "firm", deletedAt: null }],
			[{ kind: "firm", deletedAt: null }],
		])

		const { assertSameFirmOrIndependent } = await import("./firm-scope")
		await expect(
			assertSameFirmOrIndependent("client-1", "enp-1", {
				clientActiveContext: "firm",
				jobWorkspaceSubOrgId: "firm-1",
			})
		).resolves.toBe("same_firm")
	})

	it("allows independent client with firm ENP on firm job when enterprise intake is active", async () => {
		mockDbSelectSequence([
			[{ subOrgId: "personal-enp", firmSubOrgId: "firm-1", kind: "personal", deletedAt: null }],
			[{ kind: "firm", deletedAt: null }],
			[{ kind: "firm", deletedAt: null }],
			[{ id: "intake-sub-1" }],
		])

		const { assertSameFirmOrIndependent } = await import("./firm-scope")
		await expect(
			assertSameFirmOrIndependent("client-1", "enp-1", {
				clientActiveContext: "personal",
				jobWorkspaceSubOrgId: "firm-1",
			})
		).resolves.toBe("intake")
	})

	describe("public booking of a firm-affiliated ENP (QUA-294)", () => {
		it("allows a public personal client to book a firm ENP's personal practice", async () => {
			mockDbSelectSequence([
				[{ subOrgId: "personal-enp", firmSubOrgId: "firm-1", kind: "personal", deletedAt: null }],
				[{ kind: "firm", deletedAt: null }],
			])
			const { assertSameFirmOrIndependent } = await import("./firm-scope")
			await expect(
				assertSameFirmOrIndependent("public-client", "firm-enp", {
					clientActiveContext: "personal",
				})
			).resolves.toBe("independent")
		})

		it("allows the created personal-practice job (non-firm workspace) for session/review access", async () => {
			mockDbSelectSequence([
				[{ subOrgId: "personal-enp", firmSubOrgId: "firm-1", kind: "personal", deletedAt: null }],
				[{ kind: "firm", deletedAt: null }],
				[{ kind: "personal", deletedAt: null }],
			])
			const { assertSameFirmOrIndependent } = await import("./firm-scope")
			await expect(
				assertSameFirmOrIndependent("public-client", "firm-enp", {
					jobWorkspaceSubOrgId: "public-client-personal",
				})
			).resolves.toBe("independent")
		})

		it("still blocks a context-less check (why upload callers must pass the session context)", async () => {
			mockDbSelectSequence([
				[{ subOrgId: "personal-enp", firmSubOrgId: "firm-1", kind: "personal", deletedAt: null }],
				[{ kind: "firm", deletedAt: null }],
				[], // no enterprise intake
			])
			const { assertSameFirmOrIndependent } = await import("./firm-scope")
			await expect(assertSameFirmOrIndependent("public-client", "firm-enp")).rejects.toMatchObject({
				code: "FORBIDDEN",
			})
		})

		it("keeps firm pairing for a client in another firm's workspace", async () => {
			workspaceMock.effectiveFirmIdForWorkspace.mockReturnValue("firm-2")
			mockDbSelectSequence([
				[{ subOrgId: "personal-enp", firmSubOrgId: "firm-1", kind: "personal", deletedAt: null }],
				[{ kind: "firm", deletedAt: null }],
			])
			const { assertSameFirmOrIndependent } = await import("./firm-scope")
			await expect(
				assertSameFirmOrIndependent("firm2-client", "firm-enp", { clientActiveContext: "firm" })
			).rejects.toMatchObject({ code: "FORBIDDEN" })
		})
	})

	describe("enterprise pool (T-014)", () => {
		function mockThenableSequence(responses: unknown[][]) {
			let call = 0
			dbMock.select.mockImplementation(() => {
				const rows = responses[Math.min(call, responses.length - 1)] ?? []
				call += 1
				const limit = jest.fn().mockResolvedValue(rows)
				const where = jest.fn().mockReturnValue({
					limit,
					then: (resolve: (v: unknown) => unknown) => resolve(rows),
				})
				const innerJoin = jest.fn().mockReturnValue({ where })
				const leftJoin = jest.fn().mockReturnValue({ where })
				const from = jest.fn().mockReturnValue({ where, innerJoin, leftJoin })
				return { from }
			})
		}
		const deptEnp = [
			{ subOrgId: "personal-enp", firmSubOrgId: "dept", kind: "personal", deletedAt: null },
		]

		beforeEach(() => {
			workspaceMock.effectiveFirmIdForWorkspace.mockReturnValue("company")
		})

		it("pairs a company client with a department ENP", async () => {
			mockThenableSequence([
				deptEnp,
				[{ kind: "firm", deletedAt: null }],
				[{ id: "company", path: "/company", status: "active" }],
				[{ id: "dept", path: "/company/dept", status: "active" }],
			])
			const { assertSameFirmOrIndependent } = await import("./firm-scope")
			await expect(
				assertSameFirmOrIndependent("client-1", "enp-1", { clientActiveContext: "firm" })
			).resolves.toBe("enterprise_pool")
		})

		it("refuses a new booking once the department is unlinked", async () => {
			mockThenableSequence([
				deptEnp,
				[{ kind: "firm", deletedAt: null }],
				[{ id: "company", path: "/company", status: "active" }],
				[],
			])
			const { assertSameFirmOrIndependent } = await import("./firm-scope")
			await expect(
				assertSameFirmOrIndependent("client-1", "enp-1", { clientActiveContext: "firm" })
			).rejects.toMatchObject({ message: expect.stringContaining("law firm") })
		})

		it("lets an in-flight pool job start after an unlink (Q6 A)", async () => {
			mockThenableSequence([
				deptEnp,
				[{ kind: "firm", deletedAt: null }],
				[{ kind: "firm", deletedAt: null }],
				[],
			])
			const { assertSameFirmOrIndependent } = await import("./firm-scope")
			await expect(
				assertSameFirmOrIndependent("client-1", "enp-1", {
					jobWorkspaceSubOrgId: "company",
					jobPairingBasis: "enterprise_pool",
					jobEnpFirmSubOrgId: "dept",
				})
			).resolves.toBe("enterprise_pool")
		})

		it("does not grandfather a pool job after the ENP changed firm", async () => {
			mockThenableSequence([
				[{ subOrgId: "personal-enp", firmSubOrgId: "other", kind: "personal", deletedAt: null }],
				[{ kind: "firm", deletedAt: null }],
				[{ kind: "firm", deletedAt: null }],
				[{ id: "company", path: "/company", status: "active" }],
				[],
			])
			const { assertSameFirmOrIndependent } = await import("./firm-scope")
			await expect(
				assertSameFirmOrIndependent("client-1", "enp-1", {
					jobWorkspaceSubOrgId: "company",
					jobPairingBasis: "enterprise_pool",
					jobEnpFirmSubOrgId: "dept",
				})
			).rejects.toBeTruthy()
		})
	})
})
