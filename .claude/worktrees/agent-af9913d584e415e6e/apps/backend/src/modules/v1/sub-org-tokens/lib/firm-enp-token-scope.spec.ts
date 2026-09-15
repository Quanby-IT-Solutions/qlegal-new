import { ORPCError } from "@orpc/server"

import { db } from "@/common/database/database.client"

import {
	assertFirmEnpCannotSelfPurchase,
	FIRM_ENP_SELF_PURCHASE_MESSAGE,
	isFirmEnpManagedBySubOrgAdmin,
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

function mockOwnerRole(ownerRole: string | null) {
	dbMock.select.mockReturnValue({
		from: jest.fn().mockReturnValue({
			innerJoin: jest.fn().mockReturnValue({
				innerJoin: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue(ownerRole ? [{ ownerRole }] : []),
					}),
				}),
			}),
		}),
	})
}

describe("isFirmEnpManagedBySubOrgAdmin", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("is true when the ENP belongs to a firm owned by a sub_org_admin", async () => {
		mockOwnerRole("sub_org_admin")
		await expect(isFirmEnpManagedBySubOrgAdmin("enp-1")).resolves.toBe(true)
	})

	it("is false for independent ENPs and empty ids", async () => {
		mockOwnerRole("none")
		await expect(isFirmEnpManagedBySubOrgAdmin("enp-1")).resolves.toBe(false)
		mockOwnerRole(null)
		await expect(isFirmEnpManagedBySubOrgAdmin("enp-1")).resolves.toBe(false)
		await expect(isFirmEnpManagedBySubOrgAdmin("")).resolves.toBe(false)
		expect(dbMock.select).toHaveBeenCalledTimes(2)
	})
})

describe("assertFirmEnpCannotSelfPurchase", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("rejects self-purchase for firm ENPs", async () => {
		mockOwnerRole("sub_org_admin")
		await expect(assertFirmEnpCannotSelfPurchase("firm-enp")).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: FIRM_ENP_SELF_PURCHASE_MESSAGE,
		})
	})

	it("lets independent ENPs continue past the firm gate", async () => {
		mockOwnerRole("none")
		await expect(assertFirmEnpCannotSelfPurchase("independent-enp")).resolves.toBeUndefined()
	})
})
