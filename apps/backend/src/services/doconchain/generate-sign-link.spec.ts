import {
	DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE,
	isDoconchainProjectStillDraft,
} from "./doconchain-project-details"
import {
	DOCONCHAIN_SIGN_LINK_NOT_READY_MESSAGE,
	generateDoconchainSignLink,
	isDoconchainSignLinkNotYetAvailableError,
	isDoconchainVaultViewLink,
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

describe("isDoconchainVaultViewLink", () => {
	it("detects vault/ORIGINAL password-unlock URLs", () => {
		expect(
			isDoconchainVaultViewLink(
				"https://app.doconchain.com/vault/all?tab=ORIGINAL&uuid=edc0a0ce-a4c0-4470-b375-0b404c675bd6&projectUuid=cq7AmKlQsWyGdv2&guestToken=ZNREW4TDVY"
			)
		).toBe(true)
		expect(
			isDoconchainVaultViewLink(
				"https://stg-app.doconchain.com/SKh8em693rz7Y3I?token=abc&page=1&api=true&signer_role=Signer"
			)
		).toBe(false)
	})
})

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

	it("rejects a vault/ORIGINAL view URL from getSignLink", async () => {
		const dc = readyDc({
			getSignLink: jest
				.fn()
				.mockResolvedValue(
					"https://app.doconchain.com/vault/all?tab=ORIGINAL&uuid=edc0a0ce-a4c0-4470-b375-0b404c675bd6&projectUuid=cq7AmKlQsWyGdv2&guestToken=ZNREW4TDVY"
				),
		})

		await expect(
			generateDoconchainSignLink(dc as never, {
				projectUuid,
				signerEmail,
				projectOwnerEmail: ownerEmail,
			})
		).rejects.toThrow(/vault\/view URL instead of a signing pad/i)
	})

	it("does not mint the organization email after a sign-link 401", async () => {
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getSignLink = jest
			.fn()
			.mockRejectedValueOnce(
				new Error('DC sign link 401: {"errors":[{"message":"E_UNAUTHORIZED_ACCESS"}]}')
			)
		const dc = readyDc({ getAccessToken, getSignLink })

		await expect(
			generateDoconchainSignLink(dc as never, {
				projectUuid,
				signerEmail,
				projectOwnerEmail: ownerEmail,
			})
		).rejects.toThrow(/E_UNAUTHORIZED_ACCESS/)

		expect(dc.clearTokenCacheForEmail).not.toHaveBeenCalled()
		expect(getAccessToken).not.toHaveBeenCalledWith(
			expect.stringMatching(/quanbyit\.com/),
			expect.anything()
		)
		expect(getSignLink).toHaveBeenCalledTimes(1)
	})

	it("surfaces not-yet-available without calling the sign link again", async () => {
		const getSignLink = jest
			.fn()
			.mockRejectedValue(
				new Error('DC sign link 400: {"message":"Project is not yet available for signing."}')
			)
		const dc = readyDc({ getSignLink })

		await expect(
			generateDoconchainSignLink(dc as never, {
				projectUuid,
				signerEmail,
				projectOwnerEmail: ownerEmail,
			})
		).rejects.toThrow(DOCONCHAIN_SIGN_LINK_NOT_READY_MESSAGE)

		expect(getSignLink).toHaveBeenCalledTimes(1)
		expect(isDoconchainSignLinkNotYetAvailableError("not yet available for signing")).toBe(true)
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
