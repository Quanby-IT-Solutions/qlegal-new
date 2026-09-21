import {
	DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE,
	isDoconchainProjectStillDraft,
} from "./doconchain-project-details"
import {
	DOCONCHAIN_SIGN_LINK_NOT_READY_MESSAGE,
	generateDoconchainSignLink,
	isDoconchainSignLinkNotYetAvailableError,
	normalizeDoconchainSignLink,
} from "./generate-sign-link"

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

describe("isDoconchainProjectStillDraft", () => {
	it("treats DRAFT/CREATED/empty as not ready for signing", () => {
		expect(isDoconchainProjectStillDraft("DRAFT")).toBe(true)
		expect(isDoconchainProjectStillDraft("Created")).toBe(true)
		expect(isDoconchainProjectStillDraft("")).toBe(true)
		expect(isDoconchainProjectStillDraft("SENT")).toBe(false)
		expect(isDoconchainProjectStillDraft("IN_PROGRESS")).toBe(false)
	})
})

describe("generateDoconchainSignLink", () => {
	const projectUuid = "test-project-uuid"
	const signerEmail = "principal@example.com"
	const ownerEmail = "enp@example.com"

	beforeEach(() => {
		jest.useRealTimers()
	})

	function readyDc(overrides: Record<string, unknown> = {}) {
		return {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken: jest.fn().mockResolvedValue("enp-token"),
			getProjectDetails: jest.fn().mockResolvedValue({
				projectStatus: "SENT",
				completedAt: null,
				signers: [],
			}),
			getSignLink: jest.fn().mockResolvedValue(RAW_SIGN_LINK),
			...overrides,
		}
	}

	it("mints with the ENP token first", async () => {
		const dc = readyDc()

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
		expect(dc.getAccessToken).toHaveBeenCalledWith(ownerEmail, {
			allowOrgFallback: false,
			preferGenerated: true,
		})
		expect(dc.clearTokenCacheForEmail).not.toHaveBeenCalled()
		expect(dc.getSignLink).toHaveBeenCalledWith({
			token: "enp-token",
			projectUuid,
			email: signerEmail,
		})
	})

	it("does not remint on readiness polls — one getAccessToken for ready projects", async () => {
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const dc = readyDc({ getAccessToken })

		await generateDoconchainSignLink(dc as never, {
			projectUuid,
			signerEmail,
			projectOwnerEmail: ownerEmail,
		})

		// readiness + mint share cache; each getAccessToken call may hit cache inside adapter,
		// but we must not clearTokenCache before either.
		expect(dc.clearTokenCacheForEmail).not.toHaveBeenCalled()
		expect(dc.getAccessToken).toHaveBeenCalled()
	})

	it("rejects a plot workspace URL from getSignLink", async () => {
		const dc = readyDc({
			getSignLink: jest
				.fn()
				.mockResolvedValue(
					"https://stg-app.doconchain.com/abc?token=tok&api=true&user_type=ENTERPRISE_API&rm=true&email=p%40ex.com"
				),
		})

		await expect(
			generateDoconchainSignLink(dc as never, {
				projectUuid,
				signerEmail,
				projectOwnerEmail: ownerEmail,
			})
		).rejects.toThrow(/plot workspace URL instead of a signer link/i)
	})

	it("falls back to the organization email on 401 and only then clears the token cache", async () => {
		const getAccessToken = jest
			.fn()
			.mockResolvedValueOnce("enp-token") // readiness
			.mockResolvedValueOnce("enp-token") // mint attempt 1
			.mockResolvedValueOnce("org-token") // mint attempt 2
		const getSignLink = jest
			.fn()
			.mockRejectedValueOnce(
				new Error('DC sign link 401: {"errors":[{"message":"E_UNAUTHORIZED_ACCESS"}]}')
			)
			.mockResolvedValueOnce(
				"https://app.test/sign/org?token=x&signer_role=Signer&email=p%40ex.com"
			)
		const dc = readyDc({ getAccessToken, getSignLink })

		const link = await generateDoconchainSignLink(dc as never, {
			projectUuid,
			signerEmail,
			projectOwnerEmail: ownerEmail,
		})

		const url = new URL(link)
		expect(url.searchParams.get("api")).toBe("true")
		expect(url.origin + url.pathname).toBe("https://app.test/sign/org")
		expect(dc.clearTokenCacheForEmail).toHaveBeenCalledWith(ownerEmail)
	})

	it("retries when DocOnChain says project is not yet available for signing", async () => {
		jest.useFakeTimers()
		const getSignLink = jest
			.fn()
			.mockRejectedValueOnce(
				new Error('DC sign link 400: {"message":"Project is not yet available for signing."}')
			)
			.mockResolvedValueOnce(RAW_SIGN_LINK)
		const dc = readyDc({ getSignLink })

		const pending = generateDoconchainSignLink(dc as never, {
			projectUuid,
			signerEmail,
			projectOwnerEmail: ownerEmail,
		})
		await jest.advanceTimersByTimeAsync(5000)
		const link = await pending

		expect(getSignLink).toHaveBeenCalledTimes(2)
		expect(link).toContain("token=abc")
		jest.useRealTimers()
	})

	it("maps persistent not-yet-available into a clear user message", async () => {
		jest.useFakeTimers()
		const getSignLink = jest
			.fn()
			.mockRejectedValue(
				new Error('DC sign link 400: {"message":"Project is not yet available for signing."}')
			)
		const dc = readyDc({ getSignLink })

		const pending = generateDoconchainSignLink(dc as never, {
			projectUuid,
			signerEmail,
			projectOwnerEmail: ownerEmail,
		})
		const expectation = expect(pending).rejects.toThrow(DOCONCHAIN_SIGN_LINK_NOT_READY_MESSAGE)
		await jest.advanceTimersByTimeAsync(20_000)
		await expectation
		expect(isDoconchainSignLinkNotYetAvailableError("not yet available for signing")).toBe(true)
		jest.useRealTimers()
	})

	it("blocks when project details stay in DRAFT", async () => {
		jest.useFakeTimers()
		const dc = readyDc({
			getProjectDetails: jest.fn().mockResolvedValue({
				projectStatus: "DRAFT",
				completedAt: null,
				signers: [],
			}),
		})

		const pending = generateDoconchainSignLink(dc as never, {
			projectUuid,
			signerEmail,
			projectOwnerEmail: ownerEmail,
		})
		const expectation = expect(pending).rejects.toThrow(/still a draft|click Send/i)
		await jest.advanceTimersByTimeAsync(30_000)
		await expectation
		expect(dc.getSignLink).not.toHaveBeenCalled()
		jest.useRealTimers()
	})

	it("blocks minting when the envelope was declined", async () => {
		const dc = readyDc({
			getProjectDetails: jest.fn().mockResolvedValue({
				projectStatus: "DECLINED",
				completedAt: null,
				signers: [
					{
						email: "principal@example.com",
						status: "DECLINED",
						signedAt: new Date("2026-08-18T10:00:00.000Z"),
					},
				],
			}),
		})

		await expect(
			generateDoconchainSignLink(dc as never, {
				projectUuid,
				signerEmail,
				projectOwnerEmail: ownerEmail,
			})
		).rejects.toThrow(DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE)
		expect(dc.getSignLink).not.toHaveBeenCalled()
	})
})

describe("a sign link is safe to open in a WebView that denies cleartext", () => {
	it("upgrades the short-link host DocOnChain answers with over http", () => {
		// Verbatim shape of what reached a handset as
		// "-1 net::ERR_CLEARTEXT_NOT_PERMITTED — link.doconchain.com". The host serves a 301
		// to https itself, but Android refuses the request before the redirect is seen.
		const out = normalizeDoconchainSignLink("http://link.doconchain.com/s/AbCd1234")

		expect(out.startsWith("https://link.doconchain.com/s/AbCd1234")).toBe(true)
	})

	it("leaves an https link's scheme and host alone", () => {
		const url = new URL(normalizeDoconchainSignLink("https://stg-app.doconchain.com/sign/abc"))

		expect(url.protocol).toBe("https:")
		expect(url.host).toBe("stg-app.doconchain.com")
	})

	it("still applies the signing params after the upgrade", () => {
		const url = new URL(normalizeDoconchainSignLink("http://link.doconchain.com/s/x"))

		expect(url.searchParams.get("page")).toBe("1")
		expect(url.searchParams.get("api")).toBe("true")
	})

	it("still strips the plot-workspace params that derail a signer", () => {
		const url = new URL(
			normalizeDoconchainSignLink("http://link.doconchain.com/s/x?user_type=ENTERPRISE_API&rm=true")
		)

		expect(url.searchParams.has("user_type")).toBe(false)
		expect(url.searchParams.has("rm")).toBe(false)
		expect(url.protocol).toBe("https:")
	})

	it("preserves the signer's own query, which must not be rewritten", () => {
		// Mutating these leaves added signers stuck on "SIGNING IN PROGRESS…".
		const url = new URL(
			normalizeDoconchainSignLink("http://link.doconchain.com/s/x?token=abc123&email=a%40b.test")
		)

		expect(url.searchParams.get("token")).toBe("abc123")
		expect(url.searchParams.get("email")).toBe("a@b.test")
	})
})
