import {
	assertDoconchainEditDraftPlotLink,
	finalizeDoconchainPlotLinkForClient,
	isDoconchainPlotWorkspaceUrlReady,
	mintPresignedDoconchainAccessLink,
	normalizeDoconchainPlotLink,
	preferEnterpriseApiPlotOpenUrl,
	rawDoconchainPlotLinkIndicatesNonApiProject,
} from "./generate-plot-link"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_TOKEN: undefined,
		DOCONCHAIN_FORCE_GENERATED_TOKEN: "false",
	},
	doconchainOrgEmailFallback: () => undefined,
}))

describe("assertDoconchainEditDraftPlotLink", () => {
	const owner = "mavis@example.com"

	it("accepts path-session ENTERPRISE_API plot URLs without query tokens", () => {
		const gold =
			"https://stg-app.doconchain.com/O9YBBdPZx9ahKpL?page=1&user_type=ENTERPRISE_API&email=mavis%40example.com&signer_role=Signer&api=true"
		expect(rawDoconchainPlotLinkIndicatesNonApiProject(gold)).toBe(false)
		const normalized = normalizeDoconchainPlotLink(gold)
		expect(() => assertDoconchainEditDraftPlotLink(normalized, owner)).not.toThrow()
		expect(isDoconchainPlotWorkspaceUrlReady(normalized, owner)).toBe(true)
		const params = new URL(normalized).searchParams
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("api")).toBe("true")
		expect(params.get("rm")).toBe("true")
	})

	it("rejects signer-shell URLs that lack user_type=ENTERPRISE_API before open", () => {
		const signerShell =
			"https://stg-app.doconchain.com/ljWPcvSBZCwzytZ?token=MR3GH0DW56&api_token=xyz&page=1&email=mavis%40example.com&signer_role=Signer&api=true"
		expect(rawDoconchainPlotLinkIndicatesNonApiProject(signerShell)).toBe(true)
	})

	it("accepts API plot workspace URLs with token and api=true", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink(
				"https://stg-app.doconchain.com/VTeWzi9qD9giX9L?token=3HSLP239XR&page=1&email=mavis%40example.com&signer_role=Signer&api=true",
				owner
			)
		).not.toThrow()
	})

	it("adds api=true when DocOnChain returns token without api mode", () => {
		const normalized = normalizeDoconchainPlotLink(
			"https://stg-app.doconchain.com/SKh8em693rz7Y3I?token=abc&page=1&user_type=ENTERPRISE_API&email=mavis%40example.com&signer_role=Signer&rm=true"
		)
		expect(new URL(normalized).searchParams.get("api")).toBe("true")
		expect(() => assertDoconchainEditDraftPlotLink(normalized, owner)).not.toThrow()
	})

	it("adds api=true for enterprise plot URLs even without token params", () => {
		const normalized = normalizeDoconchainPlotLink(
			"https://stg-app.doconchain.com/SKh8em693rz7Y3I?page=1&user_type=ENTERPRISE_API&email=mavis%40example.com&signer_role=Signer&rm=true"
		)
		expect(new URL(normalized).searchParams.get("api")).toBe("true")
	})

	it("adds user_type and rm=true when DocOnChain returns token-only plot URLs", () => {
		const normalized = normalizeDoconchainPlotLink(
			"https://stg-app.doconchain.com/8kQCRcM9nbVqU5X?token=abc&api_token=xyz&page=1&email=mavis%40example.com&signer_role=Signer&api=true"
		)
		const params = new URL(normalized).searchParams
		expect(params.get("api")).toBe("true")
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("rm")).toBe("true")
	})

	it("rejects enterprise editor URLs without session token", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink(
				"https://stg-app.doconchain.com/25OqJsFzwi7sKQH?page=1&user_type=ENTERPRISE_API&email=mavis%40example.com&signer_role=Signer",
				owner
			)
		).toThrow(/enterprise project editor without a session token/i)
	})

	it("detects non-API-integrated plot URLs before normalization", () => {
		const badUrl =
			"https://stg-app.doconchain.com/UsUsEKnj8EzCVAF?token=EB0KQJ4I3O&api_token=xyz&page=1&email=mavis%40example.com&signer_role=Signer&api=true"
		expect(rawDoconchainPlotLinkIndicatesNonApiProject(badUrl)).toBe(true)
		expect(isDoconchainPlotWorkspaceUrlReady(normalizeDoconchainPlotLink(badUrl), owner)).toBe(true)
	})

	it("rejects DocOnChain short plot links until they are expanded", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink("https://link.doconchain.com/abc123", owner)
		).toThrow(/short plot links must be expanded/i)
		expect(isDoconchainPlotWorkspaceUrlReady("https://link.doconchain.com/abc123", owner)).toBe(
			false
		)
	})

	it("rejects viewer plot links", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink(
				"https://stg-app.doconchain.com/abc?token=abc&api=true&signer_role=Viewer&email=mavis%40example.com",
				owner
			)
		).toThrow(/viewer/i)
	})

	it("fixes token-only plot URLs missing API workspace params", () => {
		const badUrl =
			"https://stg-app.doconchain.com/UsUsEKnj8EzCVAF?token=REKLEMDPQU&api_token=xyz&page=1&email=mavis%40example.com&signer_role=Signer&api=true"
		const opened = preferEnterpriseApiPlotOpenUrl(badUrl)
		expect(isDoconchainPlotWorkspaceUrlReady(opened, owner)).toBe(true)
		const params = new URL(opened).searchParams
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("rm")).toBe("true")
		expect(params.has("token")).toBe(false)
		expect(() => finalizeDoconchainPlotLinkForClient(badUrl, owner)).not.toThrow()
		expect(finalizeDoconchainPlotLinkForClient(badUrl, owner)).toBe(opened)
	})

	it("strips tokens from prelive path-session signer-shell URLs (sb-app)", () => {
		const raw =
			"https://sb-app.doconchain.com/DqoKQ1p6GRj2xKH?token=MP4Q2J81C0&api_token=Y210amh3NDU1MDAxeWdhNW83cW1kZWk0dQ&page=1&email=iceiceicebell%40gmail.com&signer_role=Signer&api=true"
		expect(rawDoconchainPlotLinkIndicatesNonApiProject(raw)).toBe(true)
		const opened = finalizeDoconchainPlotLinkForClient(raw, "iceiceicebell@gmail.com")
		const params = new URL(opened).searchParams
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(params.get("rm")).toBe("true")
		expect(params.has("token")).toBe(false)
		expect(params.has("api_token")).toBe(false)
		expect(params.get("email")).toBe("iceiceicebell@gmail.com")
	})

	it("strips query tokens from path-session ENTERPRISE_API plot URLs before open", () => {
		const pathSession =
			"https://stg-app.doconchain.com/O9YBBdPZx9ahKpL?token=MR3GH0DW56&api_token=xyz&page=1&user_type=ENTERPRISE_API&email=mavis%40example.com&signer_role=Signer&api=true"
		const opened = preferEnterpriseApiPlotOpenUrl(pathSession)
		const params = new URL(opened).searchParams
		expect(params.has("token")).toBe(false)
		expect(params.has("api_token")).toBe(false)
		expect(params.get("user_type")).toBe("ENTERPRISE_API")
		expect(isDoconchainPlotWorkspaceUrlReady(opened, owner)).toBe(true)
		expect(() => finalizeDoconchainPlotLinkForClient(pathSession, owner)).not.toThrow()
	})

	it("injects project owner email when plot link email is missing or mismatched", () => {
		const missingEmail =
			"https://stg-app.doconchain.com/O9YBBdPZx9ahKpL?page=1&user_type=ENTERPRISE_API&signer_role=Signer&api=true"
		const finalized = finalizeDoconchainPlotLinkForClient(missingEmail, owner)
		expect(new URL(finalized).searchParams.get("email")).toBe(owner)

		const wrongEmail =
			"https://stg-app.doconchain.com/O9YBBdPZx9ahKpL?page=1&user_type=ENTERPRISE_API&email=other%40example.com&signer_role=Signer&api=true"
		const fixed = finalizeDoconchainPlotLinkForClient(wrongEmail, owner)
		expect(new URL(fixed).searchParams.get("email")).toBe(owner)
	})

	it("detects plot URLs that still lack workspace params", () => {
		expect(
			isDoconchainPlotWorkspaceUrlReady(
				"https://stg-app.doconchain.com/abc?token=abc&api=true&email=mavis%40example.com&signer_role=Signer",
				owner
			)
		).toBe(false)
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

	it("keeps the project when the API-integration flag is true without minting a plot link", async () => {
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
	it("expands short links and injects ENTERPRISE_API workspace params", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const shortLink = "https://link.doconchain.com/EUorn0eV"
		const expanded =
			"https://sb-app.doconchain.com/PIryZf2stYTUpMw?token=LX1544Q5U5&api_token=xyz&page=1&email=enp%40example.com&signer_role=Signer"
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest.fn().mockResolvedValue(shortLink)
		const expandDoconchainShortPlotLinkOnce = jest.fn().mockResolvedValue(expanded)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			expandDoconchainShortPlotLinkOnce,
		}

		const link = await generateDoconchainPlotLink(dc as never, {
			projectUuid: "project-uuid",
			projectOwnerEmail: "enp@example.com",
		})

		expect(expandDoconchainShortPlotLinkOnce).toHaveBeenCalledWith(shortLink)
		const url = new URL(link)
		expect(url.searchParams.get("api")).toBe("true")
		expect(url.searchParams.get("user_type")).toBe("ENTERPRISE_API")
		expect(url.searchParams.get("rm")).toBe("true")
	})

	it("normalizes expanded DocOnChain signer-shell URLs into the plot workspace", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const raw =
			"https://stg-app.doconchain.com/UsUsEKnj8EzCVAF?token=abc&api_token=xyz&page=1&email=enp%40example.com&signer_role=Signer&api=true"
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest.fn().mockResolvedValue(raw)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			expandDoconchainShortPlotLinkOnce: jest.fn(),
		}

		const link = await generateDoconchainPlotLink(dc as never, {
			projectUuid: "project-uuid",
			projectOwnerEmail: "enp@example.com",
		})

		const url = new URL(link)
		expect(url.searchParams.get("api")).toBe("true")
		expect(url.searchParams.get("user_type")).toBe("ENTERPRISE_API")
		expect(url.searchParams.get("rm")).toBe("true")
		expect(link).not.toBe(raw)
	})

	it("reuses cached ENP token on first attempt and only clears cache after 401", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const readyUrl =
			"https://stg-app.doconchain.com/abc?token=abc&page=1&email=enp%40example.com&signer_role=Signer&user_type=ENTERPRISE_API&rm=true&api=true"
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
		}

		const link = await generateDoconchainPlotLink(dc as never, {
			projectUuid: "project-uuid",
			projectOwnerEmail: "enp@example.com",
		})

		expect(new URL(link).searchParams.get("user_type")).toBe("ENTERPRISE_API")
		expect(getAccessToken).toHaveBeenCalledTimes(2)
		expect(getEditDraftProjectLink).toHaveBeenCalledTimes(2)
		expect(dc.clearTokenCacheForEmail).toHaveBeenCalledTimes(1)
		expect(dc.clearTokenCacheForEmail).toHaveBeenCalledWith("enp@example.com")
	})
})

describe("mintPresignedDoconchainAccessLink", () => {
	it("returns the normalized project workspace link for pre-signed ENP sealing", async () => {
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest
			.fn()
			.mockResolvedValue(
				"https://stg-app.doconchain.com/abc?token=abc&page=1&email=enp%40example.com&signer_role=Signer&user_type=ENTERPRISE_API&rm=true&api=true"
			)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			getSignLink: jest.fn(),
			expandDoconchainShortPlotLinkOnce: jest.fn(),
		}

		const link = await mintPresignedDoconchainAccessLink(dc as never, {
			projectUuid: "project-uuid",
			enpEmail: "enp@example.com",
		})

		expect(new URL(link).searchParams.get("api")).toBe("true")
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
