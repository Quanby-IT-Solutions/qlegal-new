import { db } from "@/common/database/database.client"
import { DoconchainInviteService } from "@/modules/v1/doconchain-invite/doconchain-invite.service"
import {
	CLIENT_ACCOUNT_ORG_INVITE_MESSAGE,
	UNKNOWN_ACCOUNT_ORG_INVITE_MESSAGE,
} from "@/modules/v1/doconchain-invite/lib/org-invite-eligibility"

jest.mock("@/config/env.config", () => ({
	env: {},
	publicAppUrl: () => "http://localhost:3000",
	doconchainOrgEmailFallback: () => null,
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	},
}))

const dbMock = db as unknown as {
	select: jest.Mock
}

function chain(rows: unknown[]) {
	const api: Record<string, unknown> = {}
	const self = () => api
	api.from = jest.fn(self)
	api.innerJoin = jest.fn(self)
	api.where = jest.fn(self)
	api.orderBy = jest.fn().mockResolvedValue(rows)
	api.limit = jest.fn().mockResolvedValue(rows)
	return api
}

function mockSelectSequence(results: unknown[][]) {
	dbMock.select.mockReset()
	for (const rows of results) {
		dbMock.select.mockReturnValueOnce(chain(rows))
	}
}

describe("DoconchainInviteService.assertEmailEligibleForEnpOrgInvite", () => {
	const service = new DoconchainInviteService({} as never, {} as never)

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("rejects an email with no Quanby account", async () => {
		mockSelectSequence([[]])
		await expect(
			service.assertEmailEligibleForEnpOrgInvite("new.enp@firm.ph")
		).rejects.toMatchObject({
			message: UNKNOWN_ACCOUNT_ORG_INVITE_MESSAGE,
		})
	})

	it("allows an existing Electronic Notary", async () => {
		mockSelectSequence([[{ id: "enp-user-1" }], [{ userId: "enp-user-1" }]])
		await expect(
			service.assertEmailEligibleForEnpOrgInvite("notary@firm.ph")
		).resolves.toBeUndefined()
	})

	it("rejects an existing client account", async () => {
		mockSelectSequence([[{ id: "client-user-1" }], []])
		await expect(
			service.assertEmailEligibleForEnpOrgInvite("client@firm.ph")
		).rejects.toMatchObject({
			message: CLIENT_ACCOUNT_ORG_INVITE_MESSAGE,
		})
	})
})
