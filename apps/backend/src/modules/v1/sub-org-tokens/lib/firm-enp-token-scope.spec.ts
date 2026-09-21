import { db } from "@/common/database/database.client"

import {
	assertFirmEnpCannotSelfPurchase,
	FIRM_ENP_SELF_PURCHASE_MESSAGE,
	isFirmEnpManagedBySubOrgAdmin,
	managedFirmSubOrgIdForEnp,
} from "./firm-enp-token-scope"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		code: string
		constructor(code: string, options?: { message?: string }) {
			super(options?.message ?? code)
			this.code = code
		}
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

const dbMock = db as unknown as { select: jest.Mock }

/** Chain: select → from → where → limit (enp profile lookup). */
function mockEnpSelect(enp: { subOrgId: string; firmSubOrgId: string | null } | null) {
	return {
		from: jest.fn().mockReturnValue({
			where: jest.fn().mockReturnValue({
				limit: jest.fn().mockResolvedValue(enp ? [enp] : []),
			}),
		}),
	}
}

/** Chain: select → from → innerJoin → where → limit (firm owner role). */
function mockFirmOwnerSelect(row: { ownerRole: string; kind: string; deletedAt: Date | null } | null) {
	return {
		from: jest.fn().mockReturnValue({
			innerJoin: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					limit: jest.fn().mockResolvedValue(row ? [row] : []),
				}),
			}),
		}),
	}
}

describe("managedFirmSubOrgIdForEnp / isFirmEnpManagedBySubOrgAdmin", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("resolves firm via firmSubOrgId when owned by sub_org_admin", async () => {
		dbMock.select
			.mockReturnValueOnce(
				mockEnpSelect({ subOrgId: "personal-1", firmSubOrgId: "firm-1" })
			)
			.mockReturnValueOnce(
				mockFirmOwnerSelect({
					ownerRole: "sub_org_admin",
					kind: "firm",
					deletedAt: null,
				})
			)
		await expect(managedFirmSubOrgIdForEnp("enp-1")).resolves.toBe("firm-1")
	})

	it("is true when managed firm resolves", async () => {
		dbMock.select
			.mockReturnValueOnce(
				mockEnpSelect({ subOrgId: "personal-1", firmSubOrgId: "firm-1" })
			)
			.mockReturnValueOnce(
				mockFirmOwnerSelect({
					ownerRole: "sub_org_admin",
					kind: "firm",
					deletedAt: null,
				})
			)
		await expect(isFirmEnpManagedBySubOrgAdmin("enp-1")).resolves.toBe(true)
	})

	it("falls back to legacy firm-on-subOrgId", async () => {
		dbMock.select
			.mockReturnValueOnce(mockEnpSelect({ subOrgId: "firm-legacy", firmSubOrgId: null }))
			.mockReturnValueOnce(
				mockFirmOwnerSelect({
					ownerRole: "sub_org_admin",
					kind: "firm",
					deletedAt: null,
				})
			)
		await expect(managedFirmSubOrgIdForEnp("enp-1")).resolves.toBe("firm-legacy")
	})

	it("is false for independent ENPs and empty ids", async () => {
		dbMock.select
			.mockReturnValueOnce(mockEnpSelect({ subOrgId: "personal-1", firmSubOrgId: null }))
			.mockReturnValueOnce(
				mockFirmOwnerSelect({
					ownerRole: "none",
					kind: "personal",
					deletedAt: null,
				})
			)
		await expect(isFirmEnpManagedBySubOrgAdmin("enp-1")).resolves.toBe(false)

		dbMock.select.mockReturnValueOnce(mockEnpSelect(null))
		await expect(isFirmEnpManagedBySubOrgAdmin("enp-1")).resolves.toBe(false)

		await expect(isFirmEnpManagedBySubOrgAdmin("")).resolves.toBe(false)
		expect(dbMock.select).toHaveBeenCalledTimes(3)
	})
})

describe("assertFirmEnpCannotSelfPurchase", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("rejects self-purchase for firm ENPs in firm workspace", async () => {
		dbMock.select
			.mockReturnValueOnce(
				mockEnpSelect({ subOrgId: "personal-1", firmSubOrgId: "firm-1" })
			)
			.mockReturnValueOnce(
				mockFirmOwnerSelect({
					ownerRole: "sub_org_admin",
					kind: "firm",
					deletedAt: null,
				})
			)
		await expect(assertFirmEnpCannotSelfPurchase("firm-enp", "firm")).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: FIRM_ENP_SELF_PURCHASE_MESSAGE,
		})
	})

	it("allows self-purchase in personal workspace even for firm members", async () => {
		await expect(
			assertFirmEnpCannotSelfPurchase("firm-enp", "personal")
		).resolves.toBeUndefined()
		expect(dbMock.select).not.toHaveBeenCalled()
	})

	it("lets independent ENPs continue past the firm gate in firm workspace", async () => {
		dbMock.select
			.mockReturnValueOnce(mockEnpSelect({ subOrgId: "personal-1", firmSubOrgId: null }))
			.mockReturnValueOnce(
				mockFirmOwnerSelect({
					ownerRole: "none",
					kind: "personal",
					deletedAt: null,
				})
			)
		await expect(
			assertFirmEnpCannotSelfPurchase("independent-enp", "firm")
		).resolves.toBeUndefined()
	})
})
