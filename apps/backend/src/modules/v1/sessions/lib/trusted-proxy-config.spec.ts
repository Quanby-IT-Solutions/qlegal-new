import { env } from "@/config/env.config"

import { trustedProxyConfigFromEnv } from "./trusted-proxy-config"

jest.mock("@/config/env.config", () => ({ env: {} }))

const mockEnv = env as unknown as {
	SESSION_TRUSTED_PROXY_HOPS?: unknown
	SESSION_TRUSTED_PROXY_CIDRS?: unknown
}

function withEnv(hops: unknown, cidrs: unknown) {
	mockEnv.SESSION_TRUSTED_PROXY_HOPS = hops
	mockEnv.SESSION_TRUSTED_PROXY_CIDRS = cidrs
	return trustedProxyConfigFromEnv()
}

describe("trustedProxyConfigFromEnv", () => {
	it("defaults to one hop and no CIDRs (so the built-in private ranges apply)", () => {
		expect(withEnv(undefined, undefined)).toEqual({ hops: 1, cidrs: undefined })
	})

	it("reads the configured hop count", () => {
		expect(withEnv(2, undefined).hops).toBe(2)
	})

	it.each([0, -1, Number.NaN, "2", null])("falls back to 1 hop for %p", hops => {
		expect(withEnv(hops, undefined).hops).toBe(1)
	})

	it("splits the CIDR list on commas, trimming and dropping blanks", () => {
		expect(withEnv(1, " 10.0.0.0/8 , ,172.16.0.0/12,").cidrs).toEqual([
			"10.0.0.0/8",
			"172.16.0.0/12",
		])
	})

	it.each(["", "  ,  ", undefined, 42])("treats %p as no CIDRs", raw => {
		expect(withEnv(1, raw).cidrs).toBeUndefined()
	})
})
