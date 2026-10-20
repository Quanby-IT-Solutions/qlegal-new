import { db } from "@/common/database/database.client"

import type { DoconchainAdapterService } from "../doconchain-adapter.service"
import { recordEnpDoconchainOrgScopeByUserId } from "./doconchain-org-scope"
import {
	ensureDoconchainEnpMembershipForProjectCreate,
	loadSubOrgJoinTargetForEnp,
} from "./ensure-doconchain-enp-project-access"
import { resolveDoconchainApiCredentialsForEmail } from "./resolve-doconchain-api-credentials"
import { syncEnpDoconchainOrgScopeForWorkspace } from "./sync-doconchain-org-scope-for-workspace"

jest.mock("@repo/db/schema", () => ({
	enpProfiles: {
		userId: "enp_profiles.user_id",
		firstName: "enp_profiles.first_name",
		lastName: "enp_profiles.last_name",
		doconchainOrgScope: "enp_profiles.doconchain_org_scope",
	},
	users: { id: "users.id", email: "users.email" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

jest.mock("./doconchain-org-scope", () => ({
	recordEnpDoconchainOrgScopeByUserId: jest.fn().mockResolvedValue(undefined),
}))

jest.mock("./ensure-doconchain-enp-project-access", () => ({
	ensureDoconchainEnpMembershipForProjectCreate: jest.fn(),
	loadSubOrgJoinTargetForEnp: jest.fn(),
}))

jest.mock("./resolve-doconchain-api-credentials", () => ({
	resolveDoconchainApiCredentialsForEmail: jest.fn(),
}))

const ensureMock = ensureDoconchainEnpMembershipForProjectCreate as jest.Mock
const joinTargetMock = loadSubOrgJoinTargetForEnp as jest.Mock
const credentialsMock = resolveDoconchainApiCredentialsForEmail as jest.Mock
const recordMock = recordEnpDoconchainOrgScopeByUserId as jest.Mock

const FIRM_TARGET = { doconchainOrganizationId: "201", subOrganizationUuid: "sub-uuid" }
const FIRM_CREDENTIALS = {
	source: "sub-org",
	clientKey: "firm-key",
	clientSecret: "firm-secret",
	subOrganizationUuid: "sub-uuid",
}

function mockEnpRow(row: Record<string, unknown> | null) {
	const query = {
		from: jest.fn(),
		innerJoin: jest.fn(),
		where: jest.fn(),
		limit: jest.fn().mockResolvedValue(row ? [row] : []),
	}
	query.from.mockReturnValue(query)
	query.innerJoin.mockReturnValue(query)
	query.where.mockReturnValue(query)
	;(db.select as jest.Mock).mockReturnValue(query)
}

describe("syncEnpDoconchainOrgScopeForWorkspace", () => {
	const dc = {
		isConfigured: jest.fn().mockReturnValue(true),
		clearTokenCacheForEmail: jest.fn().mockResolvedValue(undefined),
	} as unknown as DoconchainAdapterService

	beforeEach(() => {
		jest.clearAllMocks()
		;(dc.isConfigured as jest.Mock).mockReturnValue(true)
		mockEnpRow({ email: "Notary@Firm.test", firstName: "Ana", lastName: "Cruz", scope: null })
		joinTargetMock.mockResolvedValue(FIRM_TARGET)
		credentialsMock.mockResolvedValue(FIRM_CREDENTIALS)
	})

	it("does nothing when DocOnChain is not configured", async () => {
		;(dc.isConfigured as jest.Mock).mockReturnValue(false)
		await expect(
			syncEnpDoconchainOrgScopeForWorkspace(dc, { userId: "enp-1", context: "firm" })
		).resolves.toBeNull()
		expect(db.select).not.toHaveBeenCalled()
	})

	it("never breaks the workspace switch when the profile lookup fails", async () => {
		const query = { from: jest.fn(), innerJoin: jest.fn(), where: jest.fn(), limit: jest.fn() }
		query.from.mockReturnValue(query)
		query.innerJoin.mockReturnValue(query)
		query.where.mockReturnValue(query)
		query.limit.mockRejectedValue(new Error('column "doconchain_org_scope" does not exist'))
		;(db.select as jest.Mock).mockReturnValue(query)

		await expect(
			syncEnpDoconchainOrgScopeForWorkspace(dc, { userId: "enp-1", context: "firm" })
		).resolves.toBeNull()
		expect(ensureMock).not.toHaveBeenCalled()
	})

	it("does nothing for a user without an ENP profile", async () => {
		mockEnpRow(null)
		await expect(
			syncEnpDoconchainOrgScopeForWorkspace(dc, { userId: "client-1", context: "personal" })
		).resolves.toBeNull()
		expect(ensureMock).not.toHaveBeenCalled()
		expect(recordMock).not.toHaveBeenCalled()
	})

	it("tags a personal-only ENP as parent without calling DocOnChain", async () => {
		joinTargetMock.mockResolvedValue(null)
		await expect(
			syncEnpDoconchainOrgScopeForWorkspace(dc, { userId: "enp-1", context: "personal" })
		).resolves.toBe("parent")
		expect(credentialsMock).not.toHaveBeenCalled()
		expect(ensureMock).not.toHaveBeenCalled()
		expect(recordMock).toHaveBeenCalledWith("enp-1", "parent")
	})

	it("tags as parent when the firm has no DocOnChain credentials on file", async () => {
		credentialsMock.mockResolvedValue(null)
		await expect(
			syncEnpDoconchainOrgScopeForWorkspace(dc, { userId: "enp-1", context: "firm" })
		).resolves.toBe("parent")
		expect(ensureMock).not.toHaveBeenCalled()
		expect(recordMock).toHaveBeenCalledWith("enp-1", "parent")
	})

	it("makes no DocOnChain calls when the account already matches the workspace", async () => {
		mockEnpRow({ email: "notary@firm.test", firstName: "Ana", lastName: "Cruz", scope: "firm" })
		await expect(
			syncEnpDoconchainOrgScopeForWorkspace(dc, { userId: "enp-1", context: "firm" })
		).resolves.toBe("firm")
		expect(ensureMock).not.toHaveBeenCalled()
		expect(dc.clearTokenCacheForEmail).not.toHaveBeenCalled()
	})

	it("moves the account into the firm sub-org when switching to the firm workspace", async () => {
		mockEnpRow({ email: "Notary@Firm.test", firstName: "Ana", lastName: "Cruz", scope: "parent" })
		ensureMock.mockResolvedValue("firm")

		await expect(
			syncEnpDoconchainOrgScopeForWorkspace(dc, { userId: "enp-1", context: "firm" })
		).resolves.toBe("firm")
		expect(ensureMock).toHaveBeenCalledWith(dc, {
			enpUserId: "enp-1",
			email: "notary@firm.test",
			firstName: "Ana",
			lastName: "Cruz",
			force: true,
			activeContext: "firm",
		})
		expect(dc.clearTokenCacheForEmail).toHaveBeenCalledWith("notary@firm.test")
	})

	it("moves the account back onto the parent org when switching to personal", async () => {
		mockEnpRow({ email: "notary@firm.test", firstName: "Ana", lastName: "Cruz", scope: "firm" })
		ensureMock.mockResolvedValue("parent")

		await expect(
			syncEnpDoconchainOrgScopeForWorkspace(dc, { userId: "enp-1", context: "personal" })
		).resolves.toBe("parent")
		expect(ensureMock).toHaveBeenCalledWith(
			dc,
			expect.objectContaining({ force: true, activeContext: "personal" })
		)
		expect(dc.clearTokenCacheForEmail).toHaveBeenCalledWith("notary@firm.test")
	})

	it("keeps cached tokens when the join could not settle the scope", async () => {
		ensureMock.mockResolvedValue(null)
		await expect(
			syncEnpDoconchainOrgScopeForWorkspace(dc, { userId: "enp-1", context: "firm" })
		).resolves.toBeNull()
		expect(dc.clearTokenCacheForEmail).not.toHaveBeenCalled()
	})

	it("never throws when DocOnChain rejects the move", async () => {
		ensureMock.mockRejectedValue(new Error("DC auto-join 429: E_TOO_MANY_REQUESTS"))
		await expect(
			syncEnpDoconchainOrgScopeForWorkspace(dc, { userId: "enp-1", context: "firm" })
		).resolves.toBeNull()
		expect(dc.clearTokenCacheForEmail).not.toHaveBeenCalled()
	})
})
