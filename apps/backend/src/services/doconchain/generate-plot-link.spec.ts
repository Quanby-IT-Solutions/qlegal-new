import {
	assertDoconchainEditDraftPlotLink,
	doconchainPlotLinkMatchesProjectUuid,
	finalizeDoconchainPlotLinkForClient,
	isDoconchainPlotWorkspaceUrlReady,
	materializeDoconchainPlotLinkForClient,
	mintPresignedDoconchainAccessLink,
	normalizeDoconchainPlotLink,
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

describe("normalizeDoconchainPlotLink / assertDoconchainEditDraftPlotLink", () => {
	it("accepts path-session ENTERPRISE_API URLs and adds rm=true", () => {
		expect(rawDoconchainPlotLinkIndicatesNonApiProject(goldEditDraftUrl)).toBe(false)
		const normalized = normalizeDoconchainPlotLink(goldEditDraftUrl)
		expect(() => assertDoconchainEditDraftPlotLink(normalized, owner)).not.toThrow()
		expect(isDoconchainPlotWorkspaceUrlReady(normalized, owner)).toBe(true)
		expect(new URL(normalized).searchParams.get("rm")).toBe("true")
		expect(new URL(normalized).searchParams.get("user_type")).toBe("ENTERPRISE_API")
		expect(new URL(normalized).searchParams.get("api")).toBe("true")
	})

	it("normalizes token+api_token URLs into ENTERPRISE_API workspace (notario)", () => {
		const signerShell =
			"https://sb-app.doconchain.com/DqoKQ1p6GRj2xKH?token=MP4Q2J81C0&api_token=xyz&page=1&email=christianmontesor%40gmail.com&signer_role=Signer"
		expect(rawDoconchainPlotLinkIndicatesNonApiProject(signerShell)).toBe(false)
		const normalized = normalizeDoconchainPlotLink(signerShell)
		expect(() => assertDoconchainEditDraftPlotLink(normalized, owner)).not.toThrow()
		expect(isDoconchainPlotWorkspaceUrlReady(normalized, owner)).toBe(true)
		const params = new URL(normalized).searchParams
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("api")).toBe("true")
		expect(params.get("rm")).toBe("true")
		expect(params.has("token")).toBe(true)
	})

	it("FIX-120523 rejects unexpanded short plot links as not ready", () => {
		const short = "https://link.doconchain.com/V43fF7KG"
		expect(() => assertDoconchainEditDraftPlotLink(short, owner)).toThrow(/short redirect/i)
		expect(isDoconchainPlotWorkspaceUrlReady(short, owner)).toBe(false)
		expect(() => finalizeDoconchainPlotLinkForClient(short, owner)).toThrow(/short redirect/i)
		expect(doconchainPlotLinkMatchesProjectUuid(short, "fzCLHrGVlfkTcCE")).toBe(false)
	})

	it("rejects viewer plot links", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink(
				normalizeDoconchainPlotLink(
					"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&user_type=ENTERPRISE_API&signer_role=Viewer&email=christianmontesor%40gmail.com&api=true"
				),
				owner
			)
		).toThrow(/viewer/i)
	})

	it("rejects edit-draft URLs for a different ENP email", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink(
				normalizeDoconchainPlotLink(
					"https://sb-app.doconchain.com/20Lm58e1A3Dakgr?page=1&user_type=ENTERPRISE_API&email=other%40example.com&signer_role=Signer&api=true"
				),
				owner
			)
		).toThrow(/different user/i)
	})

	it("finalize adds workspace params", () => {
		const out = finalizeDoconchainPlotLinkForClient(goldEditDraftUrl, owner)
		expect(new URL(out).searchParams.get("rm")).toBe("true")
		expect(new URL(out).searchParams.get("api")).toBe("true")
	})
})

describe("doconchainProjectPlotLinkNeedsRecreate", () => {
	it("does not recreate when the API-integration flag is false", async () => {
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
		).resolves.toBe(false)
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
	it("FIX-120523 expands a short edit-draft link and normalizes API workspace params", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const shortLink = "https://link.doconchain.com/V43fF7KG"
		const expandedRaw =
			"https://app.doconchain.com/fzCLHrGVlfkTcCE?page=1&user_type=ENTERPRISE_API&email=enp%40example.com&signer_role=Signer"
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest.fn().mockResolvedValue(shortLink)
		const expandDoconchainShortPlotLinkOnce = jest.fn().mockResolvedValue(expandedRaw)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			expandDoconchainShortPlotLinkOnce,
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		const link = await generateDoconchainPlotLink(dc as never, {
			projectUuid: "fzCLHrGVlfkTcCE",
			projectOwnerEmail: "enp@example.com",
		})

		expect(getEditDraftProjectLink).toHaveBeenCalledWith({
			token: "enp-token",
			projectUuid: "fzCLHrGVlfkTcCE",
		})
		expect(expandDoconchainShortPlotLinkOnce).toHaveBeenCalledWith(shortLink)
		const params = new URL(link).searchParams
		expect(params.get("api")).toBe("true")
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("rm")).toBe("true")
		expect(new URL(link).pathname).toBe("/fzCLHrGVlfkTcCE")
		expect(link).not.toContain("link.doconchain.com")
	})

	it("FIX-120523 rejects a short link that expands to a different project uuid", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const shortLink = "https://link.doconchain.com/V43fF7KG"
		const expandedRaw =
			"https://app.doconchain.com/Fj52folJYE2Pjjm?page=1&user_type=ENTERPRISE_API&email=enp%40example.com&signer_role=Signer"
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken: jest.fn().mockResolvedValue("enp-token"),
			getEditDraftProjectLink: jest.fn().mockResolvedValue(shortLink),
			expandDoconchainShortPlotLinkOnce: jest.fn().mockResolvedValue(expandedRaw),
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		await expect(
			generateDoconchainPlotLink(dc as never, {
				projectUuid: "fzCLHrGVlfkTcCE",
				projectOwnerEmail: "enp@example.com",
			})
		).rejects.toThrow(/different project/i)
	})

	it("still mints when is_api_integration is 0", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const shortLink = "https://link.doconchain.com/V43fF7KG"
		const expandedRaw =
			"https://app.doconchain.com/fzCLHrGVlfkTcCE?page=1&user_type=ENTERPRISE_API&email=enp%40example.com&signer_role=Signer"
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest.fn().mockResolvedValue(shortLink)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			expandDoconchainShortPlotLinkOnce: jest.fn().mockResolvedValue(expandedRaw),
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(false),
		}

		const link = await generateDoconchainPlotLink(dc as never, {
			projectUuid: "fzCLHrGVlfkTcCE",
			projectOwnerEmail: "enp@example.com",
		})
		expect(getEditDraftProjectLink).toHaveBeenCalled()
		expect(new URL(link).searchParams.get("api")).toBe("true")
		expect(new URL(link).pathname).toBe("/fzCLHrGVlfkTcCE")
	})

	it("normalizes token shell URLs from edit-draft instead of rejecting", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const signerShell =
			"https://sb-app.doconchain.com/UsUsEKnj8EzCVAF?token=abc&api_token=xyz&page=1&email=enp%40example.com&signer_role=Signer"
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest.fn().mockResolvedValue(signerShell)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			expandDoconchainShortPlotLinkOnce: jest.fn(),
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		const link = await generateDoconchainPlotLink(dc as never, {
			projectUuid: "UsUsEKnj8EzCVAF",
			projectOwnerEmail: "enp@example.com",
		})
		const params = new URL(link).searchParams
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("api")).toBe("true")
		expect(params.get("rm")).toBe("true")
		expect(params.has("token")).toBe(true)
	})

	it("remints once after a plot-link 401 then fails if the second attempt also 401s", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest
			.fn()
			.mockRejectedValue(
				new Error('DC plot link 401: {"errors":[{"message":"E_UNAUTHORIZED_ACCESS"}]}')
			)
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
		).rejects.toThrow(/E_UNAUTHORIZED_ACCESS/)

		expect(getAccessToken).toHaveBeenCalledTimes(2)
		expect(dc.clearTokenCacheForEmail).toHaveBeenCalledTimes(1)
		expect(getEditDraftProjectLink).toHaveBeenCalledTimes(2)
	})

	it("remints and succeeds after DocOnChain null.token plot-link 500", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const shortLink = "https://link.doconchain.com/afterRemint"
		const expandedRaw =
			"https://app.doconchain.com/fzCLHrGVlfkTcCE?page=1&user_type=ENTERPRISE_API&email=enp%40example.com&signer_role=Signer"
		const getAccessToken = jest
			.fn()
			.mockResolvedValueOnce("stale-token")
			.mockResolvedValueOnce("fresh-token")
		const getEditDraftProjectLink = jest
			.fn()
			.mockRejectedValueOnce(
				new Error(
					'DC plot link 500 {"message":"Failed to generate project link.","error":"Cannot read properties of null (reading \'token\')"}'
				)
			)
			.mockResolvedValueOnce(shortLink)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			expandDoconchainShortPlotLinkOnce: jest.fn().mockResolvedValue(expandedRaw),
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		const link = await generateDoconchainPlotLink(dc as never, {
			projectUuid: "fzCLHrGVlfkTcCE",
			projectOwnerEmail: "enp@example.com",
		})

		expect(new URL(link).searchParams.get("api")).toBe("true")
		expect(new URL(link).pathname).toBe("/fzCLHrGVlfkTcCE")
		expect(dc.clearTokenCacheForEmail).toHaveBeenCalledTimes(1)
		expect(getAccessToken).toHaveBeenCalledTimes(2)
		expect(getEditDraftProjectLink).toHaveBeenNthCalledWith(2, {
			token: "fresh-token",
			projectUuid: "fzCLHrGVlfkTcCE",
		})
	})
})

describe("mintPresignedDoconchainAccessLink", () => {
	it("returns the edit-draft workspace link for pre-signed ENP sealing", async () => {
		const { mintPresignedDoconchainAccessLink } = await import("./generate-plot-link")
		const shortLink = "https://link.doconchain.com/presignPlot"
		const expandedRaw =
			"https://app.doconchain.com/fzCLHrGVlfkTcCE?page=1&user_type=ENTERPRISE_API&email=enp%40example.com&signer_role=Signer"
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest.fn().mockResolvedValue(shortLink)
		const expandDoconchainShortPlotLinkOnce = jest.fn().mockResolvedValue(expandedRaw)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			expandDoconchainShortPlotLinkOnce,
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		const link = await mintPresignedDoconchainAccessLink(dc as never, {
			projectUuid: "fzCLHrGVlfkTcCE",
			enpEmail: "enp@example.com",
		})

		expect(getEditDraftProjectLink).toHaveBeenCalledWith({
			token: "enp-token",
			projectUuid: "fzCLHrGVlfkTcCE",
		})
		expect(expandDoconchainShortPlotLinkOnce).toHaveBeenCalledWith(shortLink)
		expect(new URL(link).searchParams.get("api")).toBe("true")
		expect(new URL(link).pathname).toBe("/fzCLHrGVlfkTcCE")
	})

	it("falls back to sign link when edit-draft returns already-sent after plotting", async () => {
		jest.resetModules()
		jest.doMock("./generate-sign-link", () => ({
			generateDoconchainSignLink: jest
				.fn()
				.mockResolvedValue(
					"https://sb-app.doconchain.com/signAbc?page=1&api=true&email=enp%40example.com"
				),
		}))
		const { mintPresignedDoconchainAccessLink } = await import("./generate-plot-link")
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest
			.fn()
			.mockRejectedValue(
				new Error('DC plot link 400: {"message":{"message":"Project has already been sent."}}')
			)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		const link = await mintPresignedDoconchainAccessLink(dc as never, {
			projectUuid: "project-uuid",
			enpEmail: "enp@example.com",
		})

		expect(link).toContain("api=true")
		expect(new URL(link).searchParams.get("user_type")).toBeNull()
		jest.dontMock("./generate-sign-link")
	})

	it("remints once on edit-draft 401 and does not fall back to a sign link", async () => {
		jest.resetModules()
		const generateDoconchainSignLink = jest.fn()
		jest.doMock("./generate-sign-link", () => ({ generateDoconchainSignLink }))
		const { mintPresignedDoconchainAccessLink } = await import("./generate-plot-link")
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest
			.fn()
			.mockRejectedValue(
				new Error('DC plot link 401: {"errors":[{"message":"E_UNAUTHORIZED_ACCESS"}]}')
			)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			readProjectApiIntegrationFlag: jest.fn().mockResolvedValue(true),
		}

		await expect(
			mintPresignedDoconchainAccessLink(dc as never, {
				projectUuid: "project-uuid",
				enpEmail: "enp@example.com",
			})
		).rejects.toThrow(/E_UNAUTHORIZED_ACCESS/)

		expect(dc.clearTokenCacheForEmail).toHaveBeenCalledTimes(1)
		expect(getEditDraftProjectLink).toHaveBeenCalledTimes(2)
		expect(generateDoconchainSignLink).not.toHaveBeenCalled()
		jest.dontMock("./generate-sign-link")
	})

	it("mints sign link only when afterPlotComplete is true (never edit-draft)", async () => {
		jest.resetModules()
		const generateDoconchainSignLink = jest
			.fn()
			.mockResolvedValue(
				"https://sb-app.doconchain.com/signOnly?page=1&api=true&email=enp%40example.com"
			)
		jest.doMock("./generate-sign-link", () => ({ generateDoconchainSignLink }))
		const { mintPresignedDoconchainAccessLink } = await import("./generate-plot-link")
		const getEditDraftProjectLink = jest.fn()
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken: jest.fn(),
			getEditDraftProjectLink,
			readProjectApiIntegrationFlag: jest.fn(),
		}

		const link = await mintPresignedDoconchainAccessLink(dc as never, {
			projectUuid: "project-uuid",
			enpEmail: "enp@example.com",
			afterPlotComplete: true,
		})

		expect(getEditDraftProjectLink).not.toHaveBeenCalled()
		expect(generateDoconchainSignLink).toHaveBeenCalled()
		expect(new URL(link).searchParams.get("user_type")).toBeNull()
		jest.dontMock("./generate-sign-link")
	})
})

describe("materializeDoconchainPlotLinkForClient", () => {
	it("FIX-120523 expands a short link and adds api=true, user_type, rm=true", async () => {
		const expandedRaw =
			"https://app.doconchain.com/fzCLHrGVlfkTcCE?page=1&user_type=ENTERPRISE_API&email=enp%40example.com&signer_role=Signer"
		const dc = {
			expandDoconchainShortPlotLinkOnce: jest.fn().mockResolvedValue(expandedRaw),
		}
		const link = await materializeDoconchainPlotLinkForClient(
			dc as never,
			"https://link.doconchain.com/V43fF7KG",
			"enp@example.com",
			"fzCLHrGVlfkTcCE"
		)
		const params = new URL(link).searchParams
		expect(params.get("api")).toBe("true")
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("rm")).toBe("true")
		expect(dc.expandDoconchainShortPlotLinkOnce).toHaveBeenCalledTimes(1)
	})

	it("throws when expansion stays on link.doconchain.com", async () => {
		const dc = {
			expandDoconchainShortPlotLinkOnce: jest
				.fn()
				.mockResolvedValue("https://link.doconchain.com/still-short"),
		}
		await expect(
			materializeDoconchainPlotLinkForClient(
				dc as never,
				"https://link.doconchain.com/V43fF7KG",
				"enp@example.com"
			)
		).rejects.toThrow(/did not expand/i)
	})
})
