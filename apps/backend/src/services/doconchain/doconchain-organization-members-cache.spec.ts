import { DoconchainAdapterService } from "./doconchain-adapter.service"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_URL: "https://sb-api2.doconchain.com",
		DOCONCHAIN_ORGANIZATION_ID: "156",
		NODE_ENV: "test",
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => "prelive_quanby@maildrop.cc",
}))

describe("DoconchainAdapterService organization member caches", () => {
	let service: DoconchainAdapterService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new DoconchainAdapterService()
		jest.spyOn(service as never, "isConfigured" as never).mockReturnValue(true as never)
	})

	it("reuses paginated roster fetches for the same token", async () => {
		const pageFetch = jest
			.spyOn(service as never, "fetchOrganizationMembersPageWithToken" as never)
			.mockResolvedValue({
				json: { data: { current_page: 1, last_page: 1, data: [] } },
				rows: [],
			} as never)

		const token = "parent-org-token"
		const fetchRows = (
			service as never as {
				fetchOrganizationMemberRowsWithToken: (t: string) => Promise<unknown[]>
			}
		).fetchOrganizationMemberRowsWithToken.bind(service)

		await fetchRows(token)
		await fetchRows(token)

		expect(pageFetch).toHaveBeenCalledTimes(1)
	})

	it("caches parent org membership checks per email", async () => {
		const withRetry = jest
			.spyOn(service as never, "withParentOrgAuthRetry" as never)
			.mockImplementation(async (operation: (token: string) => Promise<boolean>) =>
				operation("parent-org-token")
			)
		const search = jest
			.spyOn(service as never, "searchOrganizationMemberRowByEmail" as never)
			.mockResolvedValue({ email: "user@example.com", organization_id: "156" } as never)

		await service.isEmailMemberOfConfiguredParentOrganization("user@example.com")
		await service.isEmailMemberOfConfiguredParentOrganization("user@example.com")

		expect(withRetry).toHaveBeenCalledTimes(1)
		expect(search).toHaveBeenCalledTimes(1)
	})

	it("clears membership cache for an email after invalidation", async () => {
		const withRetry = jest
			.spyOn(service as never, "withParentOrgAuthRetry" as never)
			.mockImplementation(async (operation: (token: string) => Promise<boolean>) =>
				operation("parent-org-token")
			)
		jest
			.spyOn(service as never, "searchOrganizationMemberRowByEmail" as never)
			.mockResolvedValue({ email: "user@example.com", organization_id: "156" } as never)

		await service.isEmailMemberOfConfiguredParentOrganization("user@example.com")
		service.invalidateOrganizationMemberCaches("user@example.com")
		await service.isEmailMemberOfConfiguredParentOrganization("user@example.com")

		expect(withRetry).toHaveBeenCalledTimes(2)
	})
})
