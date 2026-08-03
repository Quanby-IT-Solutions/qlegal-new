import { generateDoconchainSignLink, normalizeDoconchainSignLink } from "./generate-sign-link"

const RAW_SIGN_LINK =
	"https://stg-app.doconchain.com/SKh8em693rz7Y3I?token=abc&page=1&email=principal%40example.com&signer_role=Signer"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_TOKEN: undefined,
		DOCONCHAIN_FORCE_GENERATED_TOKEN: "false",
	},
	doconchainOrgEmailFallback: () => "org@example.com",
}))

describe("normalizeDoconchainSignLink", () => {
	it("adds api=true and page without plot ENTERPRISE_API params", () => {
		const link = normalizeDoconchainSignLink(
			"https://stg-app.doconchain.com/abc?token=tok&email=p%40ex.com&signer_role=Signer"
		)
		const url = new URL(link)
		expect(url.searchParams.get("api")).toBe("true")
		expect(url.searchParams.get("page")).toBe("1")
		expect(url.searchParams.get("token")).toBe("tok")
		expect(url.searchParams.has("user_type")).toBe(false)
		expect(url.searchParams.has("rm")).toBe(false)
	})

	it("strips plot workspace params if present on a sign URL", () => {
		const link = normalizeDoconchainSignLink(
			"https://stg-app.doconchain.com/abc?token=tok&api=true&user_type=ENTERPRISE_API&rm=true&signer_role=Signer&email=p%40ex.com"
		)
		const url = new URL(link)
		expect(url.searchParams.get("api")).toBe("true")
		expect(url.searchParams.has("user_type")).toBe(false)
		expect(url.searchParams.has("rm")).toBe(false)
	})
})

describe("generateDoconchainSignLink", () => {
	const projectUuid = "test-project-uuid"
	const signerEmail = "principal@example.com"
	const ownerEmail = "enp@example.com"

	it("mints with the ENP token first", async () => {
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getSignLink = jest.fn().mockResolvedValue(RAW_SIGN_LINK)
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

		const url = new URL(link)
		expect(url.searchParams.get("api")).toBe("true")
		expect(url.searchParams.has("user_type")).toBe(false)
		expect(url.searchParams.has("rm")).toBe(false)
		expect(link).toContain("token=abc")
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
			.mockResolvedValueOnce(
				"https://app.test/sign/org?token=x&signer_role=Signer&email=p%40ex.com"
			)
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

		const url = new URL(link)
		expect(url.searchParams.get("api")).toBe("true")
		expect(url.origin + url.pathname).toBe("https://app.test/sign/org")
		expect(getAccessToken).toHaveBeenCalledTimes(2)
	})
})
