import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import type { DoconchainAdapterService } from "../doconchain-adapter.service"
import {
	ensureDoconchainEnpMembershipForProjectCreate,
	isDoconchainUnauthorizedError,
	loadSubOrgJoinTargetForEnp,
} from "./ensure-doconchain-enp-project-access"
import { resolveDoconchainApiCredentialsForEmail } from "./resolve-doconchain-api-credentials"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_ORGANIZATION_ID: "156",
		DOCONCHAIN_ORGANIZATION_MEMBER_ROLE: "Member",
	},
	doconchainOrgEmailFallback: () => "prelive_quanby@maildrop.cc",
}))

jest.mock("@repo/db/schema", () => ({
	enpProfiles: { userId: "enp_profiles.user_id", subOrgId: "enp_profiles.sub_org_id" },
	doconchainSubOrgInvites: {
		qlegalSubOrgId: "doconchain_sub_org_invites.qlegal_sub_org_id",
		doconchainOrganizationId: "doconchain_sub_org_invites.doconchain_organization_id",
		subOrganizationUuid: "doconchain_sub_org_invites.sub_organization_uuid",
		updatedAt: "doconchain_sub_org_invites.updated_at",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("./resolve-doconchain-api-credentials", () => ({
	resolveDoconchainApiCredentialsForEmail: jest.fn(),
}))

function mockSubOrgQuery(rows: unknown[]) {
	const query = {
		from: jest.fn(),
		innerJoin: jest.fn(),
		where: jest.fn(),
		orderBy: jest.fn(),
		limit: jest.fn().mockResolvedValue(rows),
	}
	query.from.mockReturnValue(query)
	query.innerJoin.mockReturnValue(query)
	query.where.mockReturnValue(query)
	query.orderBy.mockReturnValue(query)
	;(db.select as jest.Mock).mockReturnValue(query)
	return query
}

describe("isDoconchainUnauthorizedError", () => {
	it("detects 401 and E_UNAUTHORIZED_ACCESS", () => {
		expect(
			isDoconchainUnauthorizedError('DC create project 401: {"message":"E_UNAUTHORIZED_ACCESS"}')
		).toBe(true)
		expect(isDoconchainUnauthorizedError("Unauthorized access")).toBe(true)
		expect(isDoconchainUnauthorizedError("project not found")).toBe(false)
	})
})

describe("loadSubOrgJoinTargetForEnp", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns null when no invite row exists", async () => {
		mockSubOrgQuery([])
		await expect(loadSubOrgJoinTargetForEnp("enp-1")).resolves.toBeNull()
	})
})

describe("ensureDoconchainEnpMembershipForProjectCreate", () => {
	const dc = {
		joinMemberToDoconchainSubOrganization: jest.fn().mockResolvedValue(undefined),
		isEmailMemberOfConfiguredParentOrganization: jest.fn().mockResolvedValue(false),
		getAccessToken: jest.fn().mockResolvedValue("org-token"),
		autoJoinMemberInOrganization: jest
			.fn()
			.mockResolvedValue({ memberId: "1", alreadyMember: false }),
		invalidateOrganizationMemberCaches: jest.fn(),
	} as unknown as DoconchainAdapterService

	beforeEach(() => {
		jest.clearAllMocks()
		mockSubOrgQuery([
			{
				doconchainOrganizationId: "201",
				subOrganizationUuid: "sub-uuid",
			},
		])
	})

	it("parent-joins then joins firm ENPs to their DocOnChain sub-org", async () => {
		;(resolveDoconchainApiCredentialsForEmail as jest.Mock).mockResolvedValue({
			source: "sub-org",
			clientKey: "firm-key",
			clientSecret: "firm-secret",
		})

		await ensureDoconchainEnpMembershipForProjectCreate(dc, {
			enpUserId: "enp-1",
			email: "vega.clarence.09@gmail.com",
			firstName: "Clarence",
			lastName: "Vega",
		})

		expect(dc.autoJoinMemberInOrganization).toHaveBeenCalled()
		expect(dc.joinMemberToDoconchainSubOrganization).toHaveBeenCalledWith(
			expect.objectContaining({
				email: "vega.clarence.09@gmail.com",
				subOrganizationUuid: "sub-uuid",
			})
		)
	})
})
