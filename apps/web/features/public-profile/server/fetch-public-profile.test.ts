import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { fetchPublicProfile as fetchWithBase, forwardedForChain } from "./fetch-public-profile"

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

	it("returns the profile and forwards the visitor chain, never cookies", async () => {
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

	it("maps a backend 429 to a rate-limited state instead of a failure", async () => {
		fetchMock.mockResolvedValue(new Response("{}", { status: 429 }))
		expect(await fetchPublicProfile("enp_1", { forwardedFor: "203.0.113.9" })).toEqual({
			status: "rate-limited",
		})
	})

	it("forwards the whole chain it was given", async () => {
		fetchMock.mockResolvedValue(Response.json(valid))
		await fetchPublicProfile("enp_1", { forwardedFor: "203.0.113.9, 10.0.0.9" })
		expect(fetchMock.mock.calls[0]![1].headers["x-forwarded-for"]).toBe("203.0.113.9, 10.0.0.9")
	})

	it("surfaces a backend failure instead of pretending the page does not exist", async () => {
		fetchMock.mockResolvedValue(new Response("x", { status: 500 }))
		await expect(fetchPublicProfile("enp_1")).rejects.toThrow(/500/)
	})
})

describe("forwardedForChain", () => {
	const headerList = (map: Record<string, string>) => ({ get: (k: string) => map[k] ?? null })

	it("forwards the whole chain so the backend can walk its trusted proxies", () => {
		expect(
			forwardedForChain(headerList({ "x-forwarded-for": "203.0.113.9, 10.0.0.9, 172.18.0.2" }))
		).toBe("203.0.113.9, 10.0.0.9, 172.18.0.2")
	})
	it("keeps IPv6 hops", () => {
		expect(forwardedForChain(headerList({ "x-forwarded-for": "2001:db8::7, 10.0.0.9" }))).toBe(
			"2001:db8::7, 10.0.0.9"
		)
	})
	it("drops anything that is not IP-shaped and keeps only the last ten hops", () => {
		expect(
			forwardedForChain(
				headerList({ "x-forwarded-for": "evil\nheader: x, 1.1.1.1,  , <b>, 2.2.2.2" })
			)
		).toBe("1.1.1.1, 2.2.2.2")
		const many = Array.from({ length: 15 }, (_, i) => `9.9.9.${i}`).join(", ")
		expect(forwardedForChain(headerList({ "x-forwarded-for": many }))?.split(", ")).toHaveLength(10)
		expect(forwardedForChain(headerList({ "x-forwarded-for": many }))?.endsWith("9.9.9.14")).toBe(
			true
		)
	})
	it("never reads cf-connecting-ip", () => {
		expect(forwardedForChain(headerList({ "cf-connecting-ip": "8.8.8.8" }))).toBeNull()
	})
	it("falls back to a valid x-real-ip, then null", () => {
		expect(forwardedForChain(headerList({ "x-real-ip": "3.3.3.3" }))).toBe("3.3.3.3")
		expect(forwardedForChain(headerList({ "x-real-ip": "nope!" }))).toBeNull()
		expect(forwardedForChain(headerList({}))).toBeNull()
	})
})
