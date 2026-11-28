import type { INestApplication } from "@nestjs/common"

import {
	configureCors,
	CORS_EXPOSED_HEADERS,
	isResumableChunkRequest,
	stripMobileClientCorsPreflight,
	withoutCorsAllowedMobileClientHeader,
} from "./app.config"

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
		expect(isResumableChunkRequest({ method: "PATCH", path: "/api/v1/files/uploads" })).toBe(false)
		expect(
			isResumableChunkRequest({ method: "PATCH", path: "/api/v1/files/uploads/abc/complete" })
		).toBe(false)
	})
})

describe("withoutCorsAllowedMobileClientHeader", () => {
	it("drops x-qlegal-client and keeps every other requested header", () => {
		expect(
			withoutCorsAllowedMobileClientHeader(
				"X-Qlegal-Platform-Id, x-qlegal-client, Upload-Offset, Idempotency-Key"
			)
		).toBe("X-Qlegal-Platform-Id, Upload-Offset, Idempotency-Key")
		expect(withoutCorsAllowedMobileClientHeader("x-qlegal-client")).toBeUndefined()
		expect(withoutCorsAllowedMobileClientHeader(undefined)).toBeUndefined()
	})
})

describe("stripMobileClientCorsPreflight", () => {
	it("removes x-qlegal-client from the preflight request before CORS reflects it", () => {
		const req = {
			method: "OPTIONS",
			headers: {
				"access-control-request-headers": "X-Qlegal-Platform-Id, X-Qlegal-Client, Upload-Offset",
			},
		}
		const next = jest.fn()
		stripMobileClientCorsPreflight(req, {}, next)
		expect(req.headers["access-control-request-headers"]).toBe(
			"X-Qlegal-Platform-Id, Upload-Offset"
		)
		expect(next).toHaveBeenCalledTimes(1)
	})
})

describe("configureCors", () => {
	it("reflects requested headers, minus x-qlegal-client, and never exposes set-auth-token", () => {
		const enableCors = jest.fn()
		const use = jest.fn()
		configureCors({ enableCors, getHttpAdapter: () => ({ use }) } as unknown as INestApplication)
		expect(use).toHaveBeenCalledWith(stripMobileClientCorsPreflight)
		const options = enableCors.mock.calls[0]![0] as Record<string, unknown>
		// No static allow-list: the cors middleware echoes Access-Control-Request-Headers
		// after stripMobileClientCorsPreflight has dropped x-qlegal-client. That still
		// covers X-Qlegal-Platform-Id, Upload-Offset and Idempotency-Key.
		expect(options).not.toHaveProperty("allowedHeaders")
		expect(options.credentials).toBe(true)
		expect(options.exposedHeaders).toBe(CORS_EXPOSED_HEADERS)
		expect(CORS_EXPOSED_HEADERS).not.toContain("set-auth-token")
	})
})
