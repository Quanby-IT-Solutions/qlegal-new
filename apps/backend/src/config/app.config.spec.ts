import type { INestApplication } from "@nestjs/common"

import { configureCors, CORS_EXPOSED_HEADERS, isResumableChunkRequest } from "./app.config"

jest.mock("@/config/env.config", () => ({
	env: { CORS_ORIGINS: "https://app.example.com", NODE_ENV: "test" },
}))

describe("isResumableChunkRequest", () => {
	it("matches only PATCH on a resumable upload session", () => {
		expect(isResumableChunkRequest({ method: "PATCH", path: "/api/v1/files/uploads/abc" })).toBe(
			true
		)
		expect(isResumableChunkRequest({ method: "GET", path: "/api/v1/files/uploads/abc" })).toBe(
			false
		)
		expect(isResumableChunkRequest({ method: "PATCH", path: "/api/v1/files/uploads" })).toBe(
			false
		)
		expect(
			isResumableChunkRequest({ method: "PATCH", path: "/api/v1/files/uploads/abc/complete" })
		).toBe(false)
	})
})

describe("configureCors", () => {
	it("reflects requested headers, so the mobile platform header passes a preflight", () => {
		const enableCors = jest.fn()
		configureCors({ enableCors } as unknown as INestApplication)
		const options = enableCors.mock.calls[0]![0] as Record<string, unknown>
		// No allow-list: the cors middleware echoes Access-Control-Request-Headers, which
		// covers X-Qlegal-Platform-Id, Upload-Offset and Idempotency-Key.
		expect(options).not.toHaveProperty("allowedHeaders")
		expect(options.credentials).toBe(true)
		expect(options.exposedHeaders).toBe(CORS_EXPOSED_HEADERS)
		expect(CORS_EXPOSED_HEADERS).toContain("set-auth-token")
	})
})
