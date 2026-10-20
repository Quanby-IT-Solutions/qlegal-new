import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import type { DoconchainAdapterService } from "../doconchain-adapter.service"
import { recordEnpDoconchainOrgScopeByUserId } from "./doconchain-org-scope"
import {
	ensureDoconchainEnpMembershipForProjectCreate,
	isDoconchainGenerateTokenUnauthorizedError,
	isDoconchainUnauthorizedError,
	loadSubOrgJoinTargetForEnp,
	shouldRejoinEnpAfterDoconchainTokenFailure,
} from "./ensure-doconchain-enp-project-access"
import { resolveDoconchainApiCredentialsForEmail } from "./resolve-doconchain-api-credentials"
import { resolveDoconchainFirmQlegalSubOrgId } from "./resolve-doconchain-workspace-scope"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_ORGANIZATION_ID: "156",
		DOCONCHAIN_ORGANIZATION_MEMBER_ROLE: "Member",
	},
	doconchainOrgEmailFallback: () => "prelive_quanby@maildrop.cc",
}))

jest.mock("@repo/db/schema", () => ({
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

jest.mock("./resolve-doconchain-workspace-scope", () => ({
	resolveDoconchainFirmQlegalSubOrgId: jest.fn(),
}))

jest.mock("./doconchain-org-scope", () => ({
	recordEnpDoconchainOrgScopeByUserId: jest.fn().mockResolvedValue(undefined),
}))

function mockInviteQuery(rows: unknown[]) {
	const query = {
		from: jest.fn(),
		where: jest.fn(),
		orderBy: jest.fn(),
		limit: jest.fn().mockResolvedValue(rows),
	}
	query.from.mockReturnValue(query)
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

describe("DocOnChain token mint failures", () => {
	const unauthorized =
		'Could not obtain DOCONCHAIN token for configured emails. Last failure: christianmontesor@gmail.com: 401 {"message":"E_UNAUTHORIZED_ACCESS: Unauthorized access"}'

	it("treats generate-token 401 as a rejoin, including a user onboarded on the other tenant", () => {
		expect(isDoconchainGenerateTokenUnauthorizedError(unauthorized)).toBe(true)
		expect(shouldRejoinEnpAfterDoconchainTokenFailure(unauthorized)).toBe(true)
		expect(
			shouldRejoinEnpAfterDoconchainTokenFailure(
				'Could not obtain DOCONCHAIN token for configured emails. Last failure: enp@example.com: 400 {"message":"User not found."}'
			)
		).toBe(true)
		expect(shouldRejoinEnpAfterDoconchainTokenFailure("DC create project 400: corrupted PDF")).toBe(
			false
		)
	})
})

describe("loadSubOrgJoinTargetForEnp", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns null in personal workspace", async () => {
		;(resolveDoconchainFirmQlegalSubOrgId as jest.Mock).mockResolvedValue(null)
		await expect(loadSubOrgJoinTargetForEnp("enp-1", "personal")).resolves.toBeNull()
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns null when no invite row exists for the firm", async () => {
		;(resolveDoconchainFirmQlegalSubOrgId as jest.Mock).mockResolvedValue("firm-1")
		mockInviteQuery([])
		await expect(loadSubOrgJoinTargetForEnp("enp-1", "firm")).resolves.toBeNull()
	})

	it("returns the firm DocOnChain invite for an active firm workspace", async () => {
		;(resolveDoconchainFirmQlegalSubOrgId as jest.Mock).mockResolvedValue("firm-1")
		mockInviteQuery([
			{
				doconchainOrganizationId: "201",
				subOrganizationUuid: "sub-uuid",
			},
		])
		await expect(loadSubOrgJoinTargetForEnp("enp-1", "firm")).resolves.toEqual({
			doconchainOrganizationId: "201",
			subOrganizationUuid: "sub-uuid",
		})
	})
})

describe("ensureDoconchainEnpMembershipForProjectCreate", () => {
	const dc = {
		joinMemberToDoconchainSubOrganization: jest.fn().mockResolvedValue(undefined),
		isEmailMemberOfConfiguredParentOrganization: jest.fn().mockResolvedValue(false),
		getAccessToken: jest.fn().mockResolvedValue("org-token"),
		autoJoinMemberToOrganization: jest
			.fn()
			.mockResolvedValue({ memberId: "1", alreadyMember: false }),
		moveExistingOrganizationMemberToOrganization: jest.fn().mockResolvedValue(true),
		canMintParentTokenForEmail: jest.fn().mockResolvedValue(false),
		invalidateOrganizationMemberCaches: jest.fn(),
	} as unknown as DoconchainAdapterService

	beforeEach(() => {
		jest.clearAllMocks()
		;(resolveDoconchainFirmQlegalSubOrgId as jest.Mock).mockResolvedValue("firm-1")
		mockInviteQuery([
			{
				doconchainOrganizationId: "201",
				subOrganizationUuid: "sub-uuid",
			},
		])
		;(dc.moveExistingOrganizationMemberToOrganization as jest.Mock).mockResolvedValue(true)
		;(dc.canMintParentTokenForEmail as jest.Mock).mockResolvedValue(false)
		;(dc.autoJoinMemberToOrganization as jest.Mock).mockResolvedValue({
			memberId: "1",
			alreadyMember: false,
		})
	})

	it("parent-joins then joins firm ENPs to their DocOnChain sub-org", async () => {
		;(resolveDoconchainApiCredentialsForEmail as jest.Mock).mockResolvedValue({
			source: "sub-org",
			clientKey: "firm-key",
			clientSecret: "firm-secret",
		})

		await expect(
			ensureDoconchainEnpMembershipForProjectCreate(dc, {
				enpUserId: "enp-1",
				email: "vega.clarence.09@gmail.com",
				firstName: "Clarence",
				lastName: "Vega",
				activeContext: "firm",
			})
		).resolves.toBe("firm")

		// The workspace is the intent; the stored scope must not pick the key here.
		expect(resolveDoconchainApiCredentialsForEmail).toHaveBeenCalledWith(
			"vega.clarence.09@gmail.com",
			expect.objectContaining({ activeContext: "firm", ignoreOrgScope: true })
		)
		expect(dc.autoJoinMemberToOrganization).toHaveBeenCalled()
		expect(dc.joinMemberToDoconchainSubOrganization).toHaveBeenCalledWith(
			expect.objectContaining({
				email: "vega.clarence.09@gmail.com",
				subOrganizationUuid: "sub-uuid",
				knownMemberId: "1",
			})
		)
		expect(dc.moveExistingOrganizationMemberToOrganization).not.toHaveBeenCalled()
		expect(recordEnpDoconchainOrgScopeByUserId).toHaveBeenCalledWith("enp-1", "firm")
	})

	it("skips firm sub-org join in personal workspace", async () => {
		;(resolveDoconchainApiCredentialsForEmail as jest.Mock).mockResolvedValue({
			source: "parent",
			clientKey: "parent-key",
			clientSecret: "parent-secret",
		})
		;(resolveDoconchainFirmQlegalSubOrgId as jest.Mock).mockResolvedValue(null)

		await expect(
			ensureDoconchainEnpMembershipForProjectCreate(dc, {
				enpUserId: "enp-1",
				email: "vega.clarence.09@gmail.com",
				firstName: "Clarence",
				lastName: "Vega",
				activeContext: "personal",
			})
		).resolves.toBe("parent")

		expect(dc.joinMemberToDoconchainSubOrganization).not.toHaveBeenCalled()
		expect(dc.autoJoinMemberToOrganization).toHaveBeenCalled()
		expect(dc.moveExistingOrganizationMemberToOrganization).not.toHaveBeenCalled()
		expect(recordEnpDoconchainOrgScopeByUserId).toHaveBeenCalledWith("enp-1", "parent")
	})

	it("moves onto parent org when personal auto-join hits already-in-another-org", async () => {
		;(resolveDoconchainApiCredentialsForEmail as jest.Mock).mockResolvedValue({
			source: "parent",
			clientKey: "parent-key",
			clientSecret: "parent-secret",
		})
		;(resolveDoconchainFirmQlegalSubOrgId as jest.Mock).mockResolvedValue(null)
		;(dc.autoJoinMemberToOrganization as jest.Mock).mockRejectedValue(
			new Error(
				'DC auto-join 400: {"message":"You cannot add an email that already exist in your or another organization."}'
			)
		)

		await ensureDoconchainEnpMembershipForProjectCreate(dc, {
			enpUserId: "enp-1",
			email: "vega.clarence.09@gmail.com",
			firstName: "Clarence",
			lastName: "Vega",
			activeContext: "personal",
		})

		expect(dc.joinMemberToDoconchainSubOrganization).not.toHaveBeenCalled()
		expect(dc.moveExistingOrganizationMemberToOrganization).toHaveBeenCalledWith({
			email: "vega.clarence.09@gmail.com",
			organizationId: "156",
			role: "Member",
		})
	})

	it("skips the parent move when the conflicting email already mints a parent token", async () => {
		;(resolveDoconchainApiCredentialsForEmail as jest.Mock).mockResolvedValue({
			source: "parent",
			clientKey: "parent-key",
			clientSecret: "parent-secret",
		})
		;(resolveDoconchainFirmQlegalSubOrgId as jest.Mock).mockResolvedValue(null)
		;(dc.autoJoinMemberToOrganization as jest.Mock).mockRejectedValue(
			new Error(
				'DC auto-join 400: {"message":"You cannot add an email that already exist in your or another organization."}'
			)
		)
		;(dc.canMintParentTokenForEmail as jest.Mock).mockResolvedValue(true)

		await ensureDoconchainEnpMembershipForProjectCreate(dc, {
			enpUserId: "enp-1",
			email: "jocelynmarquezlaranang@gmail.com",
			firstName: "Jocelyn",
			lastName: "Laranang",
			activeContext: "personal",
		})

		expect(dc.canMintParentTokenForEmail).toHaveBeenCalledWith("jocelynmarquezlaranang@gmail.com")
		expect(dc.moveExistingOrganizationMemberToOrganization).not.toHaveBeenCalled()
	})

	it("continues to token mint when personal auto-join conflict cannot be resolved by move", async () => {
		;(resolveDoconchainApiCredentialsForEmail as jest.Mock).mockResolvedValue({
			source: "parent",
			clientKey: "parent-key",
			clientSecret: "parent-secret",
		})
		;(resolveDoconchainFirmQlegalSubOrgId as jest.Mock).mockResolvedValue(null)
		;(dc.autoJoinMemberToOrganization as jest.Mock).mockRejectedValue(
			new Error(
				'DC auto-join 400: {"message":"You cannot add an email that already exist in your or another organization."}'
			)
		)
		;(dc.moveExistingOrganizationMemberToOrganization as jest.Mock).mockResolvedValue(false)

		await expect(
			ensureDoconchainEnpMembershipForProjectCreate(dc, {
				enpUserId: "enp-1",
				email: "vega.clarence.09@gmail.com",
				firstName: "Clarence",
				lastName: "Vega",
				activeContext: "personal",
			})
		).resolves.toBeNull()
		expect(dc.moveExistingOrganizationMemberToOrganization).toHaveBeenCalled()
		// Nothing proved where the account lives, so the stored scope stays as it was.
		expect(recordEnpDoconchainOrgScopeByUserId).not.toHaveBeenCalled()
	})
})
