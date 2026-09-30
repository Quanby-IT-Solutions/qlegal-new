import { describe, expect, it } from "vitest"

import {
	getCurrentAuthPlatformId,
	resolvePlatformIdFromHeaders,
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
