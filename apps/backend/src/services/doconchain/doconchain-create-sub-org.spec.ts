import { DoconchainAdapterService } from "./doconchain-adapter.service"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_URL: "https://sb-api2.doconchain.com",
		DOCONCHAIN_ORGANIZATION_ID: "156",
		DOCONCHAIN_ORGANIZATION_UUID: "parent-org-uuid",
		NODE_ENV: "test",
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => "prelive_quanby@maildrop.cc",
}))

const createResponse = {
	message: "Sub-organization successfully created.",
	data: {
		sub_org_data: {
			parent_id: 156,
			name: "Sammmmple",
			status: "ACTIVE",
			uuid: "1ba09463-a14f-4447-9446-fbe5d8bf2f49",
			address: "asd",
			sub_organization_type_id: 131,
			id: 261,
			photo: "",
			avatar: "",
		},
		client_key: "sub-org-client-key",
		client_secret: "sub-org-client-secret",
	},
}

describe("DoconchainAdapterService.createSubOrganization", () => {
	const realFetch = global.fetch

	afterEach(() => {
		global.fetch = realFetch
		jest.restoreAllMocks()
	})

	it("reads client credentials from data.client_key / data.client_secret", async () => {
		const service = new DoconchainAdapterService()
		jest
			.spyOn(service as never, "getParentOrgAccessToken" as never)
			.mockResolvedValue("parent-token" as never)
		const fetchMock = jest.fn().mockResolvedValue({
			ok: true,
			status: 200,
			text: async () => JSON.stringify(createResponse),
		})
		global.fetch = fetchMock as never

		const created = await service.createSubOrganization({
			name: "Sammmmple",
			address: "asd",
			subOrganizationTypeName: "Department",
		})

		expect(created.uuid).toBe("1ba09463-a14f-4447-9446-fbe5d8bf2f49")
		expect(created.clientKey).toBe("sub-org-client-key")
		expect(created.clientSecret).toBe("sub-org-client-secret")
		expect(fetchMock).toHaveBeenCalledTimes(1)
	})

	const createResponseWithoutCredentials = {
		message: createResponse.message,
		data: { sub_org_data: createResponse.data.sub_org_data },
	}

	it("recovers credentials missing from the create response with one follow-up lookup", async () => {
		const service = new DoconchainAdapterService()
		jest
			.spyOn(service as never, "getParentOrgAccessToken" as never)
			.mockResolvedValue("parent-token" as never)
		const deleteSpy = jest.spyOn(service, "deleteSubOrganization")
		const fetchMock = jest
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				status: 200,
				text: async () => JSON.stringify(createResponseWithoutCredentials),
			})
			.mockResolvedValueOnce({
				ok: true,
				status: 200,
				text: async () =>
					JSON.stringify({
						data: { client_key: "late-client-key", client_secret: "late-client-secret" },
					}),
			})
		global.fetch = fetchMock as never

		const created = await service.createSubOrganization({
			name: "Sammmmple",
			address: "asd",
			subOrganizationTypeName: "Department",
		})

		expect(created.clientKey).toBe("late-client-key")
		expect(created.clientSecret).toBe("late-client-secret")
		expect(fetchMock).toHaveBeenCalledTimes(2)
		expect(deleteSpy).not.toHaveBeenCalled()
	})

	it("removes the new sub-org and fails when DocOnChain never returns its credentials", async () => {
		const service = new DoconchainAdapterService()
		jest
			.spyOn(service as never, "getParentOrgAccessToken" as never)
			.mockResolvedValue("parent-token" as never)
		jest.spyOn(service, "fetchSubOrganizations").mockResolvedValue([])
		const deleteSpy = jest
			.spyOn(service, "deleteSubOrganization")
			.mockResolvedValue({ message: "deleted" })
		global.fetch = jest
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				status: 200,
				text: async () => JSON.stringify(createResponseWithoutCredentials),
			})
			.mockResolvedValueOnce({
				ok: true,
				status: 200,
				text: async () => JSON.stringify({ data: { name: "Sammmmple" } }),
			}) as never

		await expect(
			service.createSubOrganization({
				name: "Sammmmple",
				address: "asd",
				subOrganizationTypeName: "Department",
			})
		).rejects.toThrow(/client key and client secret, so it was removed/)
		expect(deleteSpy).toHaveBeenCalledWith("1ba09463-a14f-4447-9446-fbe5d8bf2f49")
	})

	it("remints the parent token and retries once when create returns 401", async () => {
		const service = new DoconchainAdapterService()
		const getToken = jest
			.spyOn(service as never, "getParentOrgAccessToken" as never)
			.mockResolvedValueOnce("revoked-token" as never)
			.mockResolvedValueOnce("fresh-token" as never)
		jest.spyOn(service as never, "clearTokenCacheForEmail" as never).mockResolvedValue(undefined as never)
		const fetchMock = jest
			.fn()
			.mockResolvedValueOnce({
				ok: false,
				status: 401,
				text: async () => JSON.stringify({ message: "E_UNAUTHORIZED_ACCESS: Unauthorized access" }),
			})
			.mockResolvedValueOnce({
				ok: true,
				status: 200,
				text: async () => JSON.stringify(createResponse),
			})
		global.fetch = fetchMock as never

		const created = await service.createSubOrganization({
			name: "Sammmmple",
			address: "asd",
			subOrganizationTypeName: "Department",
		})

		expect(getToken).toHaveBeenCalledTimes(2)
		expect(fetchMock).toHaveBeenCalledTimes(2)
		expect(created.clientKey).toBe("sub-org-client-key")
	})
})
