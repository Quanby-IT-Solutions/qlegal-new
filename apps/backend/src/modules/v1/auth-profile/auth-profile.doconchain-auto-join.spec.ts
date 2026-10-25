import { AuthProfileService } from "@/modules/v1/auth-profile/auth-profile.service"

jest.mock("@repo/auth", () => ({
	claimPendingSubOrgAdminInvite: jest.fn().mockResolvedValue(false),
}))

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_ORGANIZATION_ID: "156",
		DOCONCHAIN_ORGANIZATION_MEMBER_ROLE: "Member",
	},
	doconchainOrgEmailFallback: () => "parent@example.com",
	publicAppUrl: () => "https://app.test",
}))

jest.mock("@/common/database/database.client", () => ({ db: {} }))

describe("AuthProfileService DocOnChain parent auto-join", () => {
	function serviceWith(dc: Record<string, jest.Mock>) {
		return new AuthProfileService(
			dc as never,
			{} as never,
			{} as never,
			{} as never,
			{} as never,
			{} as never
		)
	}

	it("coalesces concurrent joins for the same email into one DocOnChain auto-join", async () => {
		let releaseJoin: () => void = () => undefined
		const dc = {
			isConfigured: jest.fn().mockReturnValue(true),
			isEmailMemberOfConfiguredParentOrganization: jest.fn().mockResolvedValue(false),
			autoJoinMemberToOrganization: jest.fn(
				() =>
					new Promise(resolve => {
						releaseJoin = () => resolve({ alreadyMember: false, memberId: "978" })
					})
			),
		}
		const service = serviceWith(dc)
		const user = { email: "Jocelyn@Example.com", name: "Jocelyn Coronado" }

		const fromMe = service.syncDoconchainParentOrgMembershipForUser(user)
		const fromBootstrap = service.syncDoconchainParentOrgMembershipForUser({
			...user,
			email: "jocelyn@example.com",
		})
		await new Promise(resolve => setImmediate(resolve))
		releaseJoin()

		await expect(Promise.all([fromMe, fromBootstrap])).resolves.toEqual([
			expect.objectContaining({ status: "joined" }),
			expect.objectContaining({ status: "joined" }),
		])
		expect(dc.autoJoinMemberToOrganization).toHaveBeenCalledTimes(1)
	})

	it("passes structured identity to DocOnChain instead of parsing users.name", async () => {
		const dc = {
			isConfigured: jest.fn().mockReturnValue(true),
			isEmailMemberOfConfiguredParentOrganization: jest.fn().mockResolvedValue(false),
			autoJoinMemberToOrganization: jest
				.fn()
				.mockResolvedValue({ alreadyMember: false, memberId: "979" }),
		}
		const service = serviceWith(dc)

		await service.syncDoconchainParentOrgMembershipForUser(
			{ email: "maria@example.com", name: "OCR Reversed" },
			{ nameParts: { firstName: "Maria", lastName: "De La Cruz" } }
		)

		expect(dc.autoJoinMemberToOrganization).toHaveBeenCalledWith(
			expect.objectContaining({ firstName: "Maria", lastName: "De La Cruz" })
		)
	})
})
