// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest"

import { GET } from "./route"

vi.mock("@/core/lib/server-utils", () => ({
	getServerApiUrl: () => "http://backend.internal:3100/api/v1",
}))

/** A DER SEQUENCE header is enough here: the route must not touch the bytes. */
const DER = Uint8Array.from([0x30, 0x03, 0x02, 0x01, 0x01])

describe("GET /crl/quanby-signing-ca.crl", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("serves the backend CRL bytes untouched as application/pkix-crl, without credentials", async () => {
		const fetchSpy = vi.fn().mockResolvedValue(
			new Response(DER, {
				status: 200,
				headers: { "content-type": "application/pkix-crl" },
			})
		)
		vi.stubGlobal("fetch", fetchSpy)

		const response = await GET()

		expect(response.status).toBe(200)
		expect(response.headers.get("content-type")).toBe("application/pkix-crl")
		expect(response.headers.get("cache-control")).toContain("public")
		expect(new Uint8Array(await response.arrayBuffer())).toEqual(DER)

		const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit]
		expect(url).toBe("http://backend.internal:3100/api/v1/pki/crl/quanby-signing-ca.crl")
		const sent = new Headers(init.headers)
		expect(sent.has("cookie")).toBe(false)
		expect(sent.has("authorization")).toBe(false)
	})

	it("answers 503 and never an HTML page when the backend has no CA configured", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })))

		const response = await GET()

		expect(response.status).toBe(503)
		expect(response.headers.get("content-type")).toContain("text/plain")
		expect(response.headers.get("cache-control")).toBe("no-store")
	})

	it("answers 502 when the backend is unreachable", async () => {
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED")))

		const response = await GET()

		expect(response.status).toBe(502)
	})
})
