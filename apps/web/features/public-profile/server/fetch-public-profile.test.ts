import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { fetchPublicProfile as fetchWithBase, visitorForwardedFor } from "./fetch-public-profile"

const BASE = "http://backend.test/api/v1"
const fetchPublicProfile = (
	id: string,
	options: { forwardedFor?: string | null; signal?: AbortSignal } = {}
) => fetchWithBase(id, { base: BASE, ...options })

const valid = {
	id: "enp_1",
	displayName: "Atty. Ana Cruz",
	kind: "enp",
	photoUrl: null,
	city: "Makati",
	bionote: null,
	offers: { notarization: true, consultation: true },
	commission: { validUntil: "2027-01-01T00:00:00.000Z" },
	isOnline: false,
}

describe("fetchPublicProfile", () => {
	const fetchMock = vi.fn()
	beforeEach(() => {
		fetchMock.mockReset()
		vi.stubGlobal("fetch", fetchMock)
	})
	afterEach(() => vi.unstubAllGlobals())

	it("returns the profile and forwards only the visitor address", async () => {
		fetchMock.mockResolvedValue(Response.json(valid))
		const result = await fetchPublicProfile("enp_1", { forwardedFor: "203.0.113.9" })
		expect(result).toEqual({ status: "ok", profile: valid })
		const [url, init] = fetchMock.mock.calls[0]!
		expect(url).toBe("http://backend.test/api/v1/public-profile/enp_1")
		expect(init.headers["x-forwarded-for"]).toBe("203.0.113.9")
		expect(init.headers.cookie).toBeUndefined()
		expect(init.cache).toBe("no-store")
	})

	it("treats a 404 as not found", async () => {
		fetchMock.mockResolvedValue(new Response("{}", { status: 404 }))
		expect(await fetchPublicProfile("enp_1")).toEqual({ status: "not-found" })
	})

	it("answers a malformed id without calling the backend", async () => {
		for (const id of ["", "a b", "../x", "x".repeat(200), "a/b"]) {
			expect(await fetchPublicProfile(id)).toEqual({ status: "not-found" })
		}
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it("refuses a body that is not the allow-listed shape (an extra field such as email)", async () => {
		fetchMock.mockResolvedValue(Response.json({ ...valid, email: "a@b.test" }))
		await expect(fetchPublicProfile("enp_1")).rejects.toThrow(/contract/)
	})

	it("surfaces a backend failure instead of pretending the page does not exist", async () => {
		fetchMock.mockResolvedValue(new Response("x", { status: 500 }))
		await expect(fetchPublicProfile("enp_1")).rejects.toThrow(/500/)
	})
})

describe("visitorForwardedFor", () => {
	const headerList = (map: Record<string, string>) => ({ get: (k: string) => map[k] ?? null })

	it("uses the last hop, which is the one the backend trusts", () => {
		expect(visitorForwardedFor(headerList({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" }))).toBe(
			"2.2.2.2"
		)
	})
	it("falls back to x-real-ip, then null", () => {
		expect(visitorForwardedFor(headerList({ "x-real-ip": "3.3.3.3" }))).toBe("3.3.3.3")
		expect(visitorForwardedFor(headerList({}))).toBeNull()
	})
})
