import { ForbiddenException } from "@nestjs/common"
import { type Reflector } from "@nestjs/core"

import { TENANT_SUB_ORG_INPUT_PATH_KEY } from "../decorators/tenant-sub-org.decorator"
import { TenancyGuard } from "./tenancy.guard"

let enpRows: Array<{ subOrgId: string | null }> = []
jest.mock("@/common/database/database.client", () => ({
	db: {
		select: () => ({
			from: () => ({ where: () => ({ limit: async () => enpRows }) }),
		}),
	},
}))

type Ctx = {
	role: string
	subOrgIds: string[]
	adminSubOrgIds?: string[]
}

describe("TenancyGuard", () => {
	beforeEach(() => {
		enpRows = []
	})

	const makeGuard = (
		path: string | undefined,
		body: unknown,
		params: Record<string, string>,
		query: Record<string, unknown> = {},
		ctx: Ctx = { role: "client", subOrgIds: ["org-a"], adminSubOrgIds: ["org-a"] }
	) => {
		const reflector = {
			getAllAndOverride: jest.fn((key: string) =>
				key === TENANT_SUB_ORG_INPUT_PATH_KEY ? path : undefined
			),
		} as unknown as Reflector
		const guard = new TenancyGuard(reflector)
		const context = {
			switchToHttp: () => ({
				getRequest: () => ({
					body,
					params,
					query,
					qlegalSessionContext: {
						userId: "u1",
						complianceAuditAccess: false,
						activeContext: "personal" as const,
						activeSubOrgId: null,
						availableContexts: { personal: true, firm: null },
						...ctx,
					},
				}),
			}),
			getHandler: () => ({}),
			getClass: () => ({}),
		}
		return { guard, context: context as Parameters<TenancyGuard["canActivate"]>[0] }
	}

	it("allows when decorator path is absent", async () => {
		const { guard, context } = makeGuard(undefined, {}, {})
		await expect(guard.canActivate(context)).resolves.toBe(true)
	})

	it("rejects when sub_org_id is not in the caller's scope", async () => {
		const { guard, context } = makeGuard("subOrgId", { subOrgId: "org-b" }, {})
		await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException)
	})

	it("allows a client in an org they own", async () => {
		const { guard, context } = makeGuard("subOrgId", { subOrgId: "org-a" }, {})
		await expect(guard.canActivate(context)).resolves.toBe(true)
	})

	it("reads nested json path used by oRPC clients", async () => {
		const { guard, context } = makeGuard("subOrgId", { json: { subOrgId: "org-a" } }, {})
		await expect(guard.canActivate(context)).resolves.toBe(true)
	})

	it("reads sub_org_id from query string (multipart-friendly)", async () => {
		const { guard, context } = makeGuard("sub_org_id", {}, {}, { sub_org_id: "org-a" })
		await expect(guard.canActivate(context)).resolves.toBe(true)
	})

	it("reads sub-org id from route params (an ENP's own practice org)", async () => {
		enpRows = [{ subOrgId: "org-a" }]
		const { guard, context } = makeGuard(
			"id",
			{},
			{ id: "org-a" },
			{},
			{ role: "enp", subOrgIds: ["org-a"], adminSubOrgIds: [] }
		)
		await expect(guard.canActivate(context)).resolves.toBe(true)
	})

	describe("T-014: membership alone is not access", () => {
		const firm = { sub_org_id: "firm" }

		it("denies a QR-joined client whose firm workspace is in subOrgIds", async () => {
			const { guard, context } = makeGuard("sub_org_id", {}, {}, firm, {
				role: "client",
				subOrgIds: ["own", "firm"],
				adminSubOrgIds: ["own"],
			})
			await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException)
		})

		it("denies a secretary assigned to the firm", async () => {
			const { guard, context } = makeGuard("sub_org_id", {}, {}, firm, {
				role: "secretary",
				subOrgIds: ["firm"],
				adminSubOrgIds: [],
			})
			await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException)
		})

		it("denies an ENP in a firm that is not their practice org", async () => {
			enpRows = [{ subOrgId: "personal-enp" }]
			const { guard, context } = makeGuard("sub_org_id", {}, {}, firm, {
				role: "enp",
				subOrgIds: ["personal-enp", "firm"],
				adminSubOrgIds: [],
			})
			await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException)
		})

		it("allows a legacy ENP whose practice org is the firm itself", async () => {
			enpRows = [{ subOrgId: "firm" }]
			const { guard, context } = makeGuard("sub_org_id", {}, {}, firm, {
				role: "enp",
				subOrgIds: ["firm"],
				adminSubOrgIds: [],
			})
			await expect(guard.canActivate(context)).resolves.toBe(true)
		})

		it("sub_org_admin: the admin scope, not a client/workspace membership", async () => {
			const member = makeGuard("sub_org_id", {}, {}, firm, {
				role: "sub_org_admin",
				subOrgIds: ["mine", "firm"],
				adminSubOrgIds: ["mine"],
			})
			await expect(member.guard.canActivate(member.context)).rejects.toThrow(ForbiddenException)
			const admin = makeGuard("sub_org_id", {}, {}, firm, {
				role: "sub_org_admin",
				subOrgIds: ["firm"],
				adminSubOrgIds: ["firm"],
			})
			await expect(admin.guard.canActivate(admin.context)).resolves.toBe(true)
		})

		it("platform admins keep their session scope", async () => {
			const { guard, context } = makeGuard("sub_org_id", {}, {}, firm, {
				role: "admin",
				subOrgIds: ["firm"],
				adminSubOrgIds: [],
			})
			await expect(guard.canActivate(context)).resolves.toBe(true)
		})
	})
})
