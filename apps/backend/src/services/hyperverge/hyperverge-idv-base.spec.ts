import {
	HYPERVERGE_IDV_DEFAULT,
	HYPERVERGE_IDV_FALLBACK_IND,
	HYPERVERGE_IDV_FALLBACK_SGP,
	HYPERVERGE_IDV_IND,
	hypervergeAuthTokenBases,
	hypervergeHostedStartBases,
	hypervergeIdvApiBase,
	hypervergeIdvFallbackBase,
	hypervergeResultsApiBase,
	hypervergeResultsFallbackBase,
} from "./hyperverge-idv-base"

jest.mock("@/config/env.config", () => ({
	env: {
		HYPERVERGE_API_URL: undefined as string | undefined,
		HYPERVERGE_AUTH_BASE_URL: undefined as string | undefined,
	},
}))

describe("hypervergeIdvApiBase / hypervergeIdvFallbackBase", () => {
	const envMod = require("@/config/env.config") as {
		env: { HYPERVERGE_API_URL?: string; HYPERVERGE_AUTH_BASE_URL?: string }
	}

	afterEach(() => {
		envMod.env.HYPERVERGE_API_URL = undefined
		envMod.env.HYPERVERGE_AUTH_BASE_URL = undefined
	})

	it("defaults to Singapore IDV for PH", () => {
		expect(hypervergeIdvApiBase()).toBe(HYPERVERGE_IDV_DEFAULT)
		expect(HYPERVERGE_IDV_DEFAULT).toBe("https://sgp.idv.hyperverge.co")
		expect(hypervergeIdvFallbackBase()).toBe(HYPERVERGE_IDV_FALLBACK_SGP)
	})

	it("honors an explicit India IDV URL and matching state fallback", () => {
		envMod.env.HYPERVERGE_API_URL = HYPERVERGE_IDV_IND
		expect(hypervergeIdvApiBase()).toBe(HYPERVERGE_IDV_IND)
		expect(hypervergeIdvFallbackBase()).toBe(HYPERVERGE_IDV_FALLBACK_IND)
	})

	it("maps staging.ind to production India IDV (not Singapore)", () => {
		envMod.env.HYPERVERGE_API_URL = "https://staging.ind.idv.hyperverge.co"
		expect(hypervergeIdvApiBase()).toBe(HYPERVERGE_IDV_IND)
		expect(hypervergeIdvFallbackBase()).toBe(HYPERVERGE_IDV_FALLBACK_IND)
	})

	it("ignores non-idv hosts and falls back to Singapore default", () => {
		envMod.env.HYPERVERGE_API_URL = "https://auth.hyperverge.co"
		expect(hypervergeIdvApiBase()).toBe(HYPERVERGE_IDV_DEFAULT)
	})

	it("Results/Logs APIs always use Singapore even if API URL is India", () => {
		envMod.env.HYPERVERGE_API_URL = HYPERVERGE_IDV_IND
		expect(hypervergeResultsApiBase()).toBe(HYPERVERGE_IDV_DEFAULT)
		expect(hypervergeResultsFallbackBase()).toBe(HYPERVERGE_IDV_FALLBACK_SGP)
	})

	it("Results/Logs APIs use configured SGP primary with sgp-state failover", () => {
		envMod.env.HYPERVERGE_API_URL = HYPERVERGE_IDV_DEFAULT
		expect(hypervergeResultsApiBase()).toBe(HYPERVERGE_IDV_DEFAULT)
		expect(hypervergeResultsFallbackBase()).toBe(HYPERVERGE_IDV_FALLBACK_SGP)
	})

	it("auth token bases try SGP then India when primary is Singapore", () => {
		envMod.env.HYPERVERGE_API_URL = HYPERVERGE_IDV_DEFAULT
		expect(hypervergeAuthTokenBases()).toEqual([
			HYPERVERGE_IDV_DEFAULT,
			HYPERVERGE_IDV_FALLBACK_SGP,
			HYPERVERGE_IDV_IND,
			HYPERVERGE_IDV_FALLBACK_IND,
		])
	})

	it("auth token bases stay on India when primary is India", () => {
		envMod.env.HYPERVERGE_API_URL = HYPERVERGE_IDV_IND
		expect(hypervergeAuthTokenBases()).toEqual([HYPERVERGE_IDV_IND, HYPERVERGE_IDV_FALLBACK_IND])
	})

	it("hosted start prefers India when SGP is configured (SGP start is unhealthy)", () => {
		envMod.env.HYPERVERGE_API_URL = HYPERVERGE_IDV_DEFAULT
		expect(hypervergeHostedStartBases()).toEqual([
			HYPERVERGE_IDV_IND,
			HYPERVERGE_IDV_DEFAULT,
			HYPERVERGE_IDV_FALLBACK_SGP,
		])
	})
})
