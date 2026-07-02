import { generateDoconchainSignLink } from "./generate-sign-link"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_TOKEN: undefined,
		DOCONCHAIN_FORCE_GENERATED_TOKEN: "false",
	},
	doconchainOrgEmailFallback: () => "org@example.com",
}))

describe("generateDoconchainSignLink", () => {
	const projectUuid = "test-project-uuid"
	const signerEmail = "principal@example.com"
	const ownerEmail = "enp@example.com"

	it("mints with the ENP token first", async () => {
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getSignLink = jest.fn().mockResolvedValue("https://app.test/sign/abc")
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getSignLink,
		}

		const link = await generateDoconchainSignLink(dc as never, {
			projectUuid,
			signerEmail,
			projectOwnerEmail: ownerEmail,
		})

		expect(link).toBe("https://app.test/sign/abc")
		expect(getAccessToken).toHaveBeenCalledWith(ownerEmail, {
			allowOrgFallback: false,
			preferGenerated: true,
		})
		expect(getSignLink).toHaveBeenCalledWith({
			token: "enp-token",
			projectUuid,
			email: signerEmail,
		})
	})

	it("falls back to the organization email on 401", async () => {
		const getAccessToken = jest
			.fn()
			.mockResolvedValueOnce("enp-token")
			.mockResolvedValueOnce("org-token")
		const getSignLink = jest
			.fn()
			.mockRejectedValueOnce(
				new Error('DC sign link 401: {"errors":[{"message":"E_UNAUTHORIZED_ACCESS"}]}')
			)
			.mockResolvedValueOnce("https://app.test/sign/org")
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getSignLink,
		}

		const link = await generateDoconchainSignLink(dc as never, {
			projectUuid,
			signerEmail,
			projectOwnerEmail: ownerEmail,
		})

		expect(link).toBe("https://app.test/sign/org")
		expect(getAccessToken).toHaveBeenCalledTimes(2)
	})
})
