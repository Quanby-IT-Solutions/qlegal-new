import { resolveBetterAuthOriginForHeaders } from "./auth.config"

jest.mock("better-auth/node", () => ({
	toNodeHandler: jest.fn(),
}))

jest.mock("@repo/auth", () => ({
	AUTH_BASE_PATH: "/api/v1/auth",
	authEnv: {
		BETTER_AUTH_URL: "https://merged-qlegal.quanbyit.com",
		BETTER_AUTH_TRUSTED_ORIGINS:
			"https://merged-qlegal.quanbyit.com,https://merged-notarioph.quanbyit.com",
	},
	getAuthForOrigin: jest.fn(),
	normalizeTrustedOrigins: jest.fn((value: string) =>
		value
			.split(",")
			.map(origin => origin.trim().replace(/\/$/, ""))
			.filter(Boolean)
	),
	resolveRequestAuthOrigin: jest.fn(
		({
			headers,
			configuredBaseUrl,
			trustedOrigins,
		}: {
			headers: Record<string, string | string[] | undefined>
			configuredBaseUrl?: string
			trustedOrigins: string[]
		}) => {
			const origin = Array.isArray(headers.origin) ? headers.origin[0] : headers.origin
			if (origin && trustedOrigins.includes(origin)) return origin
			const forwardedHost = Array.isArray(headers["x-forwarded-host"])
				? headers["x-forwarded-host"][0]
				: headers["x-forwarded-host"]
			const forwardedProto = Array.isArray(headers["x-forwarded-proto"])
				? headers["x-forwarded-proto"][0]
				: headers["x-forwarded-proto"]
			const forwardedOrigin =
				forwardedHost && forwardedProto ? `${forwardedProto}://${forwardedHost}` : undefined
			if (forwardedOrigin && trustedOrigins.includes(forwardedOrigin)) return forwardedOrigin
			return configuredBaseUrl
		}
	),
	runWithAuthPlatformContext: jest.fn((_: unknown, callback: () => unknown) => callback()),
}))

jest.mock("@/utils/openapi", () => ({
	generateBetterAuthSchema: jest.fn(),
}))

describe("resolveBetterAuthOriginForHeaders", () => {
	const originalEnv = { ...process.env }
	const authEnv = {
		BETTER_AUTH_URL: "https://merged-qlegal.quanbyit.com",
		BETTER_AUTH_TRUSTED_ORIGINS:
			"https://merged-qlegal.quanbyit.com,https://merged-notarioph.quanbyit.com",
	}

	afterEach(() => {
		process.env = { ...originalEnv }
	})

	it("uses the trusted browser origin for cross-domain shared backend auth", () => {
		process.env.NODE_ENV = "production"

		expect(
			resolveBetterAuthOriginForHeaders(
				{
					origin: "https://merged-notarioph.quanbyit.com",
					host: "merged-qlegal.quanbyit.com",
				},
				authEnv
			)
		).toBe("https://merged-notarioph.quanbyit.com")
	})

	it("uses the trusted forwarded host for same-origin nginx /api rewrites", () => {
		process.env.NODE_ENV = "production"

		expect(
			resolveBetterAuthOriginForHeaders(
				{
					"host": "127.0.0.1:3700",
					"x-forwarded-host": "merged-notarioph.quanbyit.com",
					"x-forwarded-proto": "https",
				},
				authEnv
			)
		).toBe("https://merged-notarioph.quanbyit.com")
	})
})
