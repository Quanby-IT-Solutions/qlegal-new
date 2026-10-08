import { describe, expect, it } from "vitest"

import {
	getCurrentAuthPlatformId,
	resolvePlatformIdFromHeaders,
	resolvePlatformIdFromHeadersOrNull,
	runWithAuthPlatformContext,
} from "./platform-context.js"

describe("resolvePlatformIdFromHeaders", () => {
	it("prefers the explicit platform header for API and auth requests", () => {
		const platformId = resolvePlatformIdFromHeaders({
			"x-qlegal-platform-id": " notarioph ",
			"host": "qlegal.localhost",
		})

		expect(platformId).toBe("notarioph")
	})

	it("maps Notario hosts to the Notario platform", () => {
		const platformId = resolvePlatformIdFromHeaders({
			host: "app.notario.ph",
		})

		expect(platformId).toBe("notarioph")
	})

	it("prefers a recognized public host over a stale platform cookie", () => {
		const platformId = resolvePlatformIdFromHeaders({
			host: "merged-notarioph.quanbyit.com",
			cookie: "qlegal.platform_id=qlegal",
		})

		expect(platformId).toBe("notarioph")
	})

	it("uses the browser origin before the API host for cross-host auth requests", () => {
		const platformId = resolvePlatformIdFromHeaders({
			origin: "https://merged-notarioph.quanbyit.com",
			host: "merged-qlegal.quanbyit.com",
		})

		expect(platformId).toBe("notarioph")
	})

	it("uses the browser referer before the API host when origin is absent", () => {
		const platformId = resolvePlatformIdFromHeaders({
			referer: "https://merged-notarioph.quanbyit.com/forgot-password",
			host: "merged-qlegal.quanbyit.com",
		})

		expect(platformId).toBe("notarioph")
	})

	it("uses the platform cookie for OAuth callbacks that cannot send custom headers", () => {
		const platformId = resolvePlatformIdFromHeaders({
			cookie: "other=1; qlegal.platform_id=notarioph; better-auth.state=abc",
			host: "localhost:3001",
		})

		expect(platformId).toBe("notarioph")
	})

	it("prefers the explicit platform header over the platform cookie", () => {
		const platformId = resolvePlatformIdFromHeaders({
			"x-qlegal-platform-id": "qlegal",
			cookie: "qlegal.platform_id=notarioph",
			host: "localhost:3001",
		})

		expect(platformId).toBe("qlegal")
	})

	it("defaults to qlegal when no tenant signal is present", () => {
		const platformId = resolvePlatformIdFromHeaders({
			host: "localhost:3080",
		})

		expect(platformId).toBe("qlegal")
	})

	it("keeps the active auth platform in async request context", async () => {
		await runWithAuthPlatformContext({ "x-qlegal-platform-id": "notarioph" }, async () => {
			expect(getCurrentAuthPlatformId()).toBe("notarioph")
		})

		expect(getCurrentAuthPlatformId()).toBe("qlegal")
	})
})

describe("resolvePlatformIdFromHeadersOrNull", () => {
	// Writing platform ownership must be able to tell "the request said qlegal" apart from
	// "the request said nothing". Collapsing the two is what signs a NotarioPH user into a
	// qlegal-scoped session and then 401s every request they make afterwards.
	it("reports no platform rather than the default when the request names none", () => {
		expect(resolvePlatformIdFromHeadersOrNull({ host: "localhost:3080" })).toBeNull()
		expect(resolvePlatformIdFromHeadersOrNull(undefined)).toBeNull()
		expect(resolvePlatformIdFromHeadersOrNull({})).toBeNull()
	})

	it("still resolves every signal the reading resolver honours", () => {
		expect(resolvePlatformIdFromHeadersOrNull({ "x-qlegal-platform-id": " notarioph " })).toBe(
			"notarioph"
		)
		expect(
			resolvePlatformIdFromHeadersOrNull({ origin: "https://merged-notarioph.quanbyit.com" })
		).toBe("notarioph")
		expect(resolvePlatformIdFromHeadersOrNull({ host: "app.qlegal.ph" })).toBe("qlegal")
		expect(resolvePlatformIdFromHeadersOrNull({ cookie: "qlegal.platform_id=notarioph" })).toBe(
			"notarioph"
		)
	})

	it("agrees with resolvePlatformIdFromHeaders wherever a platform is named", () => {
		for (const headers of [
			{ "x-qlegal-platform-id": "notarioph" },
			{ origin: "https://merged-notarioph.quanbyit.com" },
			{ host: "app.qlegal.ph" },
			{ host: "localhost:3080" },
		]) {
			expect(resolvePlatformIdFromHeaders(headers)).toBe(
				resolvePlatformIdFromHeadersOrNull(headers) ?? "qlegal"
			)
		}
	})
})
