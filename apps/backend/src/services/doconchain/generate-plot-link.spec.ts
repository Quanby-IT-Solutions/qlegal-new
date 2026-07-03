import {
	assertDoconchainEditDraftPlotLink,
	mintPresignedDoconchainAccessLink,
	normalizeDoconchainPlotLink,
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

	it("rejects viewer plot links", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink(
				"https://stg-app.doconchain.com/abc?token=abc&api=true&signer_role=Viewer&email=mavis%40example.com",
				owner
			)
		).toThrow(/viewer/i)
	})
})

describe("generateDoconchainPlotLink", () => {
	it("reuses cached ENP token on first attempt and only clears cache after 401", async () => {
		const { generateDoconchainPlotLink } = await import("./generate-plot-link")
		const getAccessToken = jest.fn().mockResolvedValue("enp-token")
		const getEditDraftProjectLink = jest
			.fn()
			.mockRejectedValueOnce(
				new Error('DC plot link 401: {"errors":[{"message":"E_UNAUTHORIZED_ACCESS"}]}')
			)
			.mockResolvedValueOnce(
				"https://stg-app.doconchain.com/abc?token=abc&page=1&email=enp%40example.com&signer_role=Signer&api=true"
			)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
		}

		const link = await generateDoconchainPlotLink(dc as never, {
			projectUuid: "project-uuid",
			projectOwnerEmail: "enp@example.com",
		})

		expect(new URL(link).searchParams.get("api")).toBe("true")
		expect(getAccessToken).toHaveBeenCalledTimes(2)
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
				"https://stg-app.doconchain.com/abc?token=abc&page=1&email=enp%40example.com&signer_role=Signer"
			)
		const dc = {
			clearTokenCacheForEmail: jest.fn(),
			getAccessToken,
			getEditDraftProjectLink,
			getSignLink: jest.fn(),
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
})
