import {
	assertDoconchainEditDraftPlotLink,
	finalizeDoconchainPlotLinkForClient,
	isDoconchainPlotWorkspaceUrlReady,
	mintPresignedDoconchainAccessLink,
	rawDoconchainPlotLinkIndicatesNonApiProject,
} from "./generate-plot-link"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_TOKEN: undefined,
		DOCONCHAIN_FORCE_GENERATED_TOKEN: "false",
	},
	doconchainOrgEmailFallback: () => undefined,
}))

const owner = "christianmontesor@gmail.com"
const goldEditDraftUrl =
	"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&user_type=ENTERPRISE_API&email=christianmontesor%40gmail.com&signer_role=Signer&api=true"

describe("assertDoconchainEditDraftPlotLink", () => {
	it("accepts expanded edit-draft ENTERPRISE_API URLs from POST …/link?user_type=ENTERPRISE_API", () => {
		expect(rawDoconchainPlotLinkIndicatesNonApiProject(goldEditDraftUrl)).toBe(false)
		expect(() => assertDoconchainEditDraftPlotLink(goldEditDraftUrl, owner)).not.toThrow()
		expect(isDoconchainPlotWorkspaceUrlReady(goldEditDraftUrl, owner)).toBe(true)
		const params = new URL(goldEditDraftUrl).searchParams
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("api")).toBe("true")
		expect(params.has("token")).toBe(false)
		expect(params.has("rm")).toBe(false)
	})

	it("rejects signer-shell URLs with query tokens (wrong API shell)", () => {
		const signerShell =
			"https://sb-app.doconchain.com/DqoKQ1p6GRj2xKH?token=MP4Q2J81C0&api_token=xyz&page=1&email=iceiceicebell%40gmail.com&signer_role=Signer&api=true"
		expect(rawDoconchainPlotLinkIndicatesNonApiProject(signerShell)).toBe(true)
		expect(() => assertDoconchainEditDraftPlotLink(signerShell, owner)).toThrow(/signer-shell/i)
	})

	it("rejects DocOnChain short plot links until they are expanded", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink("https://link.doconchain.com/V43fF7KG", owner)
		).toThrow(/short plot links must be expanded/i)
		expect(isDoconchainPlotWorkspaceUrlReady("https://link.doconchain.com/V43fF7KG", owner)).toBe(
			false
		)
	})

	it("rejects viewer plot links", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink(
				"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&user_type=ENTERPRISE_API&signer_role=Viewer&email=christianmontesor%40gmail.com&api=true",
				owner
			)
		).toThrow(/viewer/i)
	})

	it("rejects edit-draft URLs for a different ENP email", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink(
				"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&user_type=ENTERPRISE_API&email=other%40example.com&signer_role=Signer&api=true",
				owner
			)
		).toThrow(/different user/i)
	})

	it("returns the validated URL unchanged from finalizeDoconchainPlotLinkForClient", () => {
		expect(finalizeDoconchainPlotLinkForClient(goldEditDraftUrl, owner)).toBe(goldEditDraftUrl)
	})
})

describe("doconchainProjectPlotLinkNeedsRecreate", () => {
	it("recreates when the API-integration flag is false", async () => {
		const { doconchainProjectPlotLinkNeedsRecreate } = await import("./generate-plot-link")
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const readProjectApiIntegrationFlag = jest.fn().mockResolvedValue(false)
		const getEditDraftProjectLink = jest.fn()
		const dc = {
			getAccessToken,
			readProjectApiIntegrationFlag,
			getEditDraftProjectLink,
		}

		await expect(
			doconchainProjectPlotLinkNeedsRecreate(dc as never, {
				projectUuid: "project-uuid",
				enpEmail: "enp@example.com",
			})
		).resolves.toBe(true)
		expect(getEditDraftProjectLink).not.toHaveBeenCalled()
	})

	it("does not recreate when the API-integration flag is true", async () => {
		const { doconchainProjectPlotLinkNeedsRecreate } = await import("./generate-plot-link")
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const readProjectApiIntegrationFlag = jest.fn().mockResolvedValue(true)
		const getEditDraftProjectLink = jest.fn()
		const dc = {
			getAccessToken,
			readProjectApiIntegrationFlag,
			getEditDraftProjectLink,
		}

		await expect(
			doconchainProjectPlotLinkNeedsRecreate(dc as never, {
				projectUuid: "project-uuid",
				enpEmail: "enp@example.com",
			})
		).resolves.toBe(false)
		expect(getEditDraftProjectLink).not.toHaveBeenCalled()
	})
})

describe("isDoconchainPlotLinkRecreateWorthyError", () => {
	it("treats Project not found as recreate-worthy (stale UUID / wrong DC owner)", async () => {
		const { isDoconchainPlotLinkRecreateWorthyError } = await import("./generate-plot-link")
		expect(
			isDoconchainPlotLinkRecreateWorthyError('DC add signer 400: {"message":"Project not found."}')
		).toBe(true)
	})
})

describe("generateDoconchainPlotLink", () => {
	it("returns the short edit-draft link for the browser to open", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const shortLink = "https://link.doconchain.com/V43fF7KG"
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest.fn().mockResolvedValue(shortLink)
		const expandDoconchainShortPlotLinkOnce = jest.fn()
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			expandDoconchainShortPlotLinkOnce,
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		const link = await generateDoconchainPlotLink(dc as never, {
			projectUuid: "project-uuid",
			projectOwnerEmail: "enp@example.com",
		})

		expect(getEditDraftProjectLink).toHaveBeenCalledWith({
			token: "enp-token",
			projectUuid: "project-uuid",
		})
		expect(expandDoconchainShortPlotLinkOnce).not.toHaveBeenCalled()
		expect(link).toBe(shortLink)
	})

	it("rejects when the project is not API-integrated (forces recreate)", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest.fn()
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			expandDoconchainShortPlotLinkOnce: jest.fn(),
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(false),
		}

		await expect(
			generateDoconchainPlotLink(dc as never, {
				projectUuid: "project-uuid",
				projectOwnerEmail: "enp@example.com",
			})
		).rejects.toThrow(/not api-integrated/i)
		expect(getEditDraftProjectLink).not.toHaveBeenCalled()
	})

	it("rejects signer-shell URLs from edit-draft (non-API-integrated project)", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const signerShell =
			"https://sb-app.doconchain.com/UsUsEKnj8EzCVAF?token=abc&api_token=xyz&page=1&email=enp%40example.com&signer_role=Signer&api=true"
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest.fn().mockResolvedValue(signerShell)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			expandDoconchainShortPlotLinkOnce: jest.fn(),
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		await expect(
			generateDoconchainPlotLink(dc as never, {
				projectUuid: "project-uuid",
				projectOwnerEmail: "enp@example.com",
			})
		).rejects.toThrow(/signer-shell/i)
	})

	it("reuses cached ENP token on first attempt and only clears cache after 401", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const readyUrl =
			"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&email=enp%40example.com&signer_role=Signer&user_type=ENTERPRISE_API&api=true"
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest
			.fn()
			.mockRejectedValueOnce(
				new Error('DC plot link 401: {"errors":[{"message":"E_UNAUTHORIZED_ACCESS"}]}')
			)
			.mockResolvedValueOnce(readyUrl)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			expandDoconchainShortPlotLinkOnce: jest.fn(),
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		const link = await generateDoconchainPlotLink(dc as never, {
			projectUuid: "project-uuid",
			projectOwnerEmail: "enp@example.com",
		})

		expect(link).toBe(readyUrl)
		expect(getAccessToken).toHaveBeenCalledTimes(2)
		expect(getEditDraftProjectLink).toHaveBeenCalledTimes(2)
		expect(dc.clearTokenCacheForEmail).toHaveBeenCalledTimes(1)
		expect(dc.clearTokenCacheForEmail).toHaveBeenCalledWith("enp@example.com")
	})
})

describe("mintPresignedDoconchainAccessLink", () => {
	it("returns the edit-draft workspace link for pre-signed ENP sealing", async () => {
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest
			.fn()
			.mockResolvedValue(
				"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&email=enp%40example.com&signer_role=Signer&user_type=ENTERPRISE_API&api=true"
			)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			getSignLink: jest.fn(),
			expandDoconchainShortPlotLinkOnce: jest.fn(),
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		const link = await mintPresignedDoconchainAccessLink(dc as never, {
			projectUuid: "project-uuid",
			enpEmail: "enp@example.com",
		})

		expect(link).toBe(
			"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&email=enp%40example.com&signer_role=Signer&user_type=ENTERPRISE_API&api=true"
		)
		expect(getEditDraftProjectLink).toHaveBeenCalledWith({
			token: "enp-token",
			projectUuid: "project-uuid",
		})
		expect(dc.getSignLink).not.toHaveBeenCalled()
	})

	it("falls back to sign link when edit-draft returns already-sent after plotting", async () => {
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest
			.fn()
			.mockRejectedValue(
				new Error('DC plot link 400: {"message":{"message":"Project has already been sent."}}')
			)
		const getSignLink = jest
			.fn()
			.mockResolvedValue(
				"https://stg-app.doconchain.com/abc?token=abc&email=enp%40example.com&signer_role=Signer"
			)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			getSignLink,
			getProjectDetails: jest.fn().mockResolvedValue({
				projectStatus: "SENT",
				completedAt: null,
				signers: [],
			}),
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		const link = await mintPresignedDoconchainAccessLink(dc as never, {
			projectUuid: "project-uuid",
			enpEmail: "enp@example.com",
		})

		expect(getSignLink).toHaveBeenCalledWith({
			token: "enp-token",
			projectUuid: "project-uuid",
			email: "enp@example.com",
		})
		expect(link).toContain("stg-app.doconchain.com")
		expect(new URL(link).searchParams.get("user_type")).toBeNull()
	})

	it("falls back to sign link when edit-draft returns 401 after plotting", async () => {
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest
			.fn()
			.mockRejectedValue(
				new Error('DC plot link 401: {"errors":[{"message":"E_UNAUTHORIZED_ACCESS"}]}')
			)
		const getSignLink = jest
			.fn()
			.mockResolvedValue(
				"https://stg-app.doconchain.com/abc?token=abc&email=enp%40example.com&signer_role=Signer"
			)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			getSignLink,
			getProjectDetails: jest.fn().mockResolvedValue({
				projectStatus: "SENT",
				completedAt: null,
				signers: [],
			}),
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		const link = await mintPresignedDoconchainAccessLink(dc as never, {
			projectUuid: "project-uuid",
			enpEmail: "enp@example.com",
		})

		expect(getSignLink).toHaveBeenCalledWith({
			token: "enp-token",
			projectUuid: "project-uuid",
			email: "enp@example.com",
		})
		expect(link).toContain("stg-app.doconchain.com")
	})

	it("mints sign link only when afterPlotComplete is true (never edit-draft)", async () => {
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest.fn()
		const getSignLink = jest
			.fn()
			.mockResolvedValue(
				"https://stg-app.doconchain.com/abc?token=abc&email=enp%40example.com&signer_role=Signer"
			)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			getSignLink,
			getProjectDetails: jest.fn().mockResolvedValue({
				projectStatus: "SENT",
				completedAt: null,
				signers: [],
			}),
		}

		const link = await mintPresignedDoconchainAccessLink(dc as never, {
			projectUuid: "project-uuid",
			enpEmail: "enp@example.com",
			afterPlotComplete: true,
		})

		expect(getSignLink).toHaveBeenCalledWith({
			token: "enp-token",
			projectUuid: "project-uuid",
			email: "enp@example.com",
		})
		expect(getEditDraftProjectLink).not.toHaveBeenCalled()
		expect(link).toContain("stg-app.doconchain.com")
		expect(new URL(link).searchParams.get("api")).toBe("true")
		expect(new URL(link).searchParams.get("user_type")).toBeNull()
	})
})
