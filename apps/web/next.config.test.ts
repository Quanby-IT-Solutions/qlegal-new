import { readFile } from "node:fs/promises"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import config from "./next.config"

describe("next security headers", () => {
	it("applies report-only CSP and baseline browser hardening headers to every web response", async () => {
		expect(config.headers).toBeTypeOf("function")

		const headers = await config.headers!()
		const globalHeaders = headers.find(entry => entry.source === "/:path*")?.headers ?? []
		const headerMap = new Map(globalHeaders.map(header => [header.key.toLowerCase(), header.value]))
		const csp = headerMap.get("content-security-policy-report-only")

		expect(csp).toContain("default-src 'self'")
		expect(csp).toContain("worker-src 'self' blob:")
		expect(csp).toContain("connect-src 'self' https: wss: ws:")
		expect(csp).toContain("frame-src 'self' https:")
		expect(headerMap.get("strict-transport-security")).toBe(
			"max-age=63072000; includeSubDomains; preload"
		)
		expect(headerMap.get("x-frame-options")).toBe("DENY")
		expect(headerMap.get("x-content-type-options")).toBe("nosniff")
		expect(headerMap.get("referrer-policy")).toBe("strict-origin-when-cross-origin")
		expect(headerMap.get("permissions-policy")).toContain("camera=(self)")
	})
})

describe("signing-ui transpile", () => {
	it("compiles @repo/signing-ui with the web app", () => {
		expect(config.transpilePackages).toContain("@repo/signing-ui")
	})
})

describe("next API rewrites", () => {
	it("keeps internal API paths from matching the public catch-all backend rewrite", async () => {
		expect(config.rewrites).toBeTypeOf("function")

		const rewrites = await config.rewrites!()
		expect(Array.isArray(rewrites)).toBe(true)
		if (!Array.isArray(rewrites)) throw new Error("Expected rewrite array")

		const sources = rewrites.map(rewrite => rewrite.source)

		for (const deniedSource of [
			"/api/v1/metrics",
			"/api/v1/docs",
			"/api/v1/spec.json",
			"/api/v1/internal/:path*",
		]) {
			expect(sources).toContain(deniedSource)
			expect(sources.indexOf(deniedSource)).toBeLessThan(sources.indexOf("/api/:path*"))
		}
	})
})

describe("auth redirects", () => {
	afterEach(() => {
		delete process.env.AUTH_REDIRECT_ORIGIN
	})

	it("adds no auth redirects when AUTH_REDIRECT_ORIGIN is unset", async () => {
		delete process.env.AUTH_REDIRECT_ORIGIN
		const redirects = await config.redirects!()
		expect(redirects.map(redirect => redirect.source)).not.toContain("/login")
	})

	it("sends customer auth entry pages to AUTH_REDIRECT_ORIGIN with a temporary redirect", async () => {
		process.env.AUTH_REDIRECT_ORIGIN = "https://notario.ph/"
		const redirects = await config.redirects!()
		const bySource = new Map(redirects.map(redirect => [redirect.source, redirect]))

		expect(bySource.get("/login")).toMatchObject({
			destination: "https://notario.ph/login",
			permanent: false,
		})
		expect(bySource.get("/register/:path*")?.destination).toBe("https://notario.ph/register/:path*")
		expect(bySource.get("/reset-password")?.destination).toBe("https://notario.ph/reset-password")
		expect(bySource.has("/mfa")).toBe(false)
		expect(bySource.has("/oauth/callback")).toBe(false)
	})
})

describe("staging edge nginx hardening", () => {
	it("denies internal API paths and applies edge rate, connection, token, and body-size controls", async () => {
		const nginxConfig = await readFile(
			path.resolve(import.meta.dirname, "../../docker/nginx/staging-edge.conf"),
			"utf8"
		)

		expect(nginxConfig).toContain("server_tokens off;")
		expect(nginxConfig).toContain("client_max_body_size 5g;")
		expect(nginxConfig).toContain(
			"limit_req_zone $binary_remote_addr zone=qlegal_auth_per_ip:10m rate=10r/m;"
		)
		expect(nginxConfig).toContain(
			"limit_conn_zone $binary_remote_addr zone=qlegal_conn_per_ip:10m;"
		)
		expect(nginxConfig).toContain("limit_req_status 429;")
		expect(nginxConfig).toContain("limit_req zone=qlegal_auth_per_ip burst=20 nodelay;")
		expect(nginxConfig).toContain("limit_conn qlegal_conn_per_ip 20;")
		expect(nginxConfig).toMatch(
			/location ~ \^\/api\/v1\/\(metrics\|docs\|spec\\\.json\|internal\(\?:\/\|\$\)\)/
		)
	})
})
