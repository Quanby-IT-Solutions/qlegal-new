import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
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
	insert: jest.Mock
}
const envMock = env as Record<string, string | undefined>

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
	const service = new DoconchainInviteService({} as never)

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

describe("DoconchainInviteService.submit", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		envMock.DOCONCHAIN_ORGANIZATION_ID = "parent-org-1"
		envMock.DOCONCHAIN_ORGANIZATION_MEMBER_ROLE = "Admin"
	})

	afterEach(() => {
		delete envMock.DOCONCHAIN_ORGANIZATION_ID
		delete envMock.DOCONCHAIN_ORGANIZATION_MEMBER_ROLE
	})

	it("auto-joins the ENP to the parent organization before adding them to the sub-org", async () => {
		const callOrder: string[] = []
		const dc = {
			autoJoinMemberToOrganization: jest.fn().mockImplementation(async () => {
				callOrder.push("auto-join")
			}),
			joinMemberToDoconchainSubOrganization: jest.fn().mockImplementation(async () => {
				callOrder.push("sub-org-join")
			}),
		}
		const service = new DoconchainInviteService(dc as never)
		jest.spyOn(service as never, "findActiveInvite").mockResolvedValue({
			id: "invite-1",
			token: "invite-token",
			doconchainOrganizationId: "170",
			subOrganizationUuid: "sub-org-uuid-1",
			name: "Testing 1",
			qlegalSubOrgId: null,
		})
		jest.spyOn(service as never, "ensureInviteHasQlegalSubOrg").mockImplementation(async row => row)
		jest.spyOn(service, "assertEmailEligibleForEnpOrgInvite").mockResolvedValue(undefined)
		dbMock.insert.mockReturnValue({
			values: jest.fn().mockReturnValue({
				onConflictDoUpdate: jest.fn().mockResolvedValue(undefined),
			}),
		})

		await service.submit({
			token: "invite-token",
			firstName: "Gener",
			lastName: "Delute",
			email: "GenerVencentDelute@gmail.com",
		})

		expect(dc.autoJoinMemberToOrganization).toHaveBeenCalledWith({
			email: "genervencentdelute@gmail.com",
			firstName: "Gener",
			lastName: "Delute",
			role: "Admin",
			organizationId: "parent-org-1",
		})
		expect(dc.joinMemberToDoconchainSubOrganization).toHaveBeenCalledWith({
			email: "genervencentdelute@gmail.com",
			firstName: "Gener",
			lastName: "Delute",
			role: "Admin",
			doconchainOrganizationId: "170",
			subOrganizationUuid: "sub-org-uuid-1",
		})
		expect(callOrder).toEqual(["auto-join", "sub-org-join"])
	})
})
