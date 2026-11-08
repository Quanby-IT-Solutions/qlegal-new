import { db } from "@/common/database/database.client"
import { getSecretaryKind } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options: { message?: string } = {}
		) {
			super(options.message)
		}
	},
}))

jest.mock("drizzle-orm", () => ({
	and: jest.fn((...conditions: unknown[]) => ({ op: "and", conditions })),
	eq: jest.fn((left: unknown, right: unknown) => ({ op: "eq", left, right })),
	inArray: jest.fn((column: unknown, values: unknown[]) => ({ op: "inArray", column, values })),
}))

jest.mock("@repo/db/schema", () => {
	const table = (name: string) =>
		new Proxy(
			{},
			{
				get: (_target, property) => `${name}.${String(property)}`,
			}
		)
	return {
		secretarySubOrgMemberships: table("secretarySubOrgMemberships"),
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	getSecretaryKind: jest.fn(),
}))

jest.mock("@/modules/v1/admin/lib/tenant-admin-scope", () => ({
	tenantSubOrgIds: jest.fn(),
}))

const mockDb = db as unknown as { select: jest.Mock }
const mockGetSecretaryKind = getSecretaryKind as jest.MockedFunction<typeof getSecretaryKind>
const mockTenantSubOrgIds = tenantSubOrgIds as jest.MockedFunction<typeof tenantSubOrgIds>

const { firmBillingSubOrgIds, requireFirmBillingScope } =
	require("./firm-billing-scope") as typeof import("./firm-billing-scope")

function ctx(partial: Partial<QlegalSessionContext> & { userId: string; role: string }): QlegalSessionContext {
	return {
		subOrgIds: [],
		...partial,
	} as QlegalSessionContext
}

function mockMembershipQuery(rows: Array<{ subOrgId: string }>) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit, then: undefined })
	// drizzle chain without limit — firmBillingSubOrgIds awaits the where() result directly
	const wherePromise = Object.assign(Promise.resolve(rows), { limit })
	where.mockReturnValue(wherePromise)
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValue({ from })
	return { from, where }
}

describe("firmBillingSubOrgIds", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns tenant firm ids for sub_org_admin", async () => {
		mockTenantSubOrgIds.mockReturnValue(["firm-1"])
		await expect(
			firmBillingSubOrgIds(ctx({ userId: "admin-1", role: "sub_org_admin", subOrgIds: ["firm-1"] }))
		).resolves.toEqual(["firm-1"])
		expect(mockTenantSubOrgIds).toHaveBeenCalled()
		expect(mockGetSecretaryKind).not.toHaveBeenCalled()
	})

	it("returns ENP firm memberships for firm secretaries", async () => {
		mockGetSecretaryKind.mockResolvedValue("enp")
		mockMembershipQuery([{ subOrgId: "firm-1" }])
		await expect(
			firmBillingSubOrgIds(
				ctx({ userId: "sec-1", role: "secretary", subOrgIds: ["firm-1"] })
			)
		).resolves.toEqual(["firm-1"])
		expect(mockGetSecretaryKind).toHaveBeenCalledWith("sec-1")
	})

	it("returns null for enterprise secretaries", async () => {
		mockGetSecretaryKind.mockResolvedValue("enterprise")
		await expect(
			firmBillingSubOrgIds(
				ctx({ userId: "sec-1", role: "secretary", subOrgIds: ["firm-1"] })
			)
		).resolves.toBeNull()
		expect(mockDb.select).not.toHaveBeenCalled()
	})

	it("returns null for secretaries without firm membership rows", async () => {
		mockGetSecretaryKind.mockResolvedValue("enp")
		mockMembershipQuery([])
		await expect(
			firmBillingSubOrgIds(
				ctx({ userId: "sec-1", role: "secretary", subOrgIds: ["firm-1"] })
			)
		).resolves.toBeNull()
	})

	it("returns null for secretaries with empty subOrgIds", async () => {
		mockGetSecretaryKind.mockResolvedValue("enp")
		await expect(
			firmBillingSubOrgIds(ctx({ userId: "sec-1", role: "secretary", subOrgIds: [] }))
		).resolves.toBeNull()
		expect(mockDb.select).not.toHaveBeenCalled()
	})

	it("returns null for other roles", async () => {
		await expect(
			firmBillingSubOrgIds(ctx({ userId: "enp-1", role: "enp", subOrgIds: ["personal-1"] }))
		).resolves.toBeNull()
	})
})

describe("requireFirmBillingScope", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns the single firm id for firm admin", async () => {
		mockTenantSubOrgIds.mockReturnValue(["firm-1"])
		await expect(
			requireFirmBillingScope(
				ctx({ userId: "admin-1", role: "sub_org_admin", subOrgIds: ["firm-1"] })
			)
		).resolves.toBe("firm-1")
	})

	it("returns the single firm id for ENP secretary", async () => {
		mockGetSecretaryKind.mockResolvedValue("enp")
		mockMembershipQuery([{ subOrgId: "firm-1" }])
		await expect(
			requireFirmBillingScope(
				ctx({ userId: "sec-1", role: "secretary", subOrgIds: ["firm-1"] })
			)
		).resolves.toBe("firm-1")
	})

	it("forbids enterprise secretaries", async () => {
		mockGetSecretaryKind.mockResolvedValue("enterprise")
		await expect(
			requireFirmBillingScope(
				ctx({ userId: "sec-1", role: "secretary", subOrgIds: ["ent-1"] })
			)
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Only firm secretaries can manage billing arrangements for their firm.",
		})
	})

	it("forbids secretaries without a firm membership", async () => {
		mockGetSecretaryKind.mockResolvedValue("enp")
		mockMembershipQuery([])
		await expect(
			requireFirmBillingScope(
				ctx({ userId: "sec-1", role: "secretary", subOrgIds: ["firm-1"] })
			)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("forbids when more than one firm is in scope", async () => {
		mockGetSecretaryKind.mockResolvedValue("enp")
		mockMembershipQuery([{ subOrgId: "firm-1" }, { subOrgId: "firm-2" }])
		await expect(
			requireFirmBillingScope(
				ctx({ userId: "sec-1", role: "secretary", subOrgIds: ["firm-1", "firm-2"] })
			)
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Billing arrangement management requires exactly one firm",
		})
	})
})
