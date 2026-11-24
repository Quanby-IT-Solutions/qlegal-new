import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadPublicProfileCached, PUBLIC_PROFILE_REVALIDATE_SECONDS } from "./cached-public-profile"
import { forwardedForChain } from "./fetch-public-profile"

/** What the page does: the visitor's chain is read per request and handed to the cached loader. */
const loadPublicProfile = (id: string) =>
	loadPublicProfileCached(id, forwardedForChain({ get: key => state.headerMap[key] ?? null }))

const state = vi.hoisted(() => ({
	store: new Map<string, unknown>(),
	cacheCalls: [] as { keyParts: string[]; options: { revalidate?: number; tags?: string[] } }[],
	headerMap: {} as Record<string, string>,
	fetchPublicProfile: vi.fn(),
}))

// A faithful miniature of the data cache: keyed by key parts only; a callback that throws stores nothing.
vi.mock("next/cache", () => ({
	unstable_cache:
		(
			callback: () => Promise<unknown>,
			keyParts: string[],
			options: { revalidate?: number; tags?: string[] }
		) =>
		async () => {
			state.cacheCalls.push({ keyParts, options })
			const key = keyParts.join("|")
			if (state.store.has(key)) return state.store.get(key)
			const value = await callback()
			state.store.set(key, value)
			return value
		},
}))
vi.mock("./public-api-base", () => ({ publicApiBase: () => "http://backend.test/api/v1" }))

vi.mock("./fetch-public-profile", async importOriginal => ({
	...(await importOriginal<typeof import("./fetch-public-profile")>()),
	fetchPublicProfile: (...args: unknown[]) => state.fetchPublicProfile(...args),
}))

const profile = { id: "enp_1", displayName: "Atty. Ana Cruz", isOnline: false }

describe("loadPublicProfile caching", () => {
	beforeEach(() => {
		state.store.clear()
		state.cacheCalls.length = 0
		state.headerMap = { "x-forwarded-for": "203.0.113.9, 10.0.0.9" }
		state.fetchPublicProfile.mockReset()
	})

	it("asks the backend once for repeated views, whoever the visitor is", async () => {
		state.fetchPublicProfile.mockResolvedValue({ status: "ok", profile })
		await loadPublicProfile("enp_1")
		state.headerMap = { "x-forwarded-for": "198.51.100.77, 10.0.0.9" }
		const second = await loadPublicProfile("enp_1")
		expect(second).toEqual({ status: "ok", profile })
		expect(state.fetchPublicProfile).toHaveBeenCalledTimes(1)
	})

	it("keys on the id and base only (never the visitor) and revalidates briefly", async () => {
		state.fetchPublicProfile.mockResolvedValue({ status: "ok", profile })
		await loadPublicProfile("enp_1")
		const call = state.cacheCalls[0]!
		expect(call.keyParts).toEqual(["public-profile", "http://backend.test/api/v1", "enp_1"])
		expect(call.options.revalidate).toBe(PUBLIC_PROFILE_REVALIDATE_SECONDS)
		expect(PUBLIC_PROFILE_REVALIDATE_SECONDS).toBeLessThanOrEqual(60)
		// One tag per id, so a certificate revoke can drop exactly this profile (T-007).
		expect(call.options.tags).toEqual(["public-profile:enp_1"])
	})

	it("never stores online status: the cached profile always says offline", async () => {
		state.fetchPublicProfile.mockResolvedValue({
			status: "ok",
			profile: { ...profile, isOnline: true },
		})
		const loaded = await loadPublicProfile("enp_1")
		expect(loaded).toEqual({ status: "ok", profile: { ...profile, isOnline: false } })
		expect(JSON.stringify([...state.store.values()])).toContain('"isOnline":false')
		expect(JSON.stringify([...state.store.values()])).not.toContain('"isOnline":true')
	})

	it("spends the visitor's forwarded chain only on a miss", async () => {
		state.fetchPublicProfile.mockResolvedValue({ status: "ok", profile })
		await loadPublicProfile("enp_1")
		expect(state.fetchPublicProfile).toHaveBeenCalledWith("enp_1", {
			base: "http://backend.test/api/v1",
			forwardedFor: "203.0.113.9, 10.0.0.9",
		})
	})

	it("caches different ids separately", async () => {
		state.fetchPublicProfile.mockResolvedValue({ status: "ok", profile })
		await loadPublicProfile("enp_1")
		await loadPublicProfile("enp_2")
		expect(state.fetchPublicProfile).toHaveBeenCalledTimes(2)
	})

	it("never stores not-found, so probing ids can not grow the cache", async () => {
		state.fetchPublicProfile.mockResolvedValue({ status: "not-found" })
		expect(await loadPublicProfile("nobody")).toEqual({ status: "not-found" })
		expect(await loadPublicProfile("nobody")).toEqual({ status: "not-found" })
		expect(state.fetchPublicProfile).toHaveBeenCalledTimes(2)
		expect(state.store.size).toBe(0)
	})

	it("never replays a 429 to later visitors", async () => {
		state.fetchPublicProfile.mockResolvedValueOnce({ status: "rate-limited" })
		expect(await loadPublicProfile("enp_1")).toEqual({ status: "rate-limited" })
		state.fetchPublicProfile.mockResolvedValueOnce({ status: "ok", profile })
		expect(await loadPublicProfile("enp_1")).toEqual({ status: "ok", profile })
		expect(state.store.size).toBe(1)
	})

	it("lets a backend failure through uncached", async () => {
		state.fetchPublicProfile.mockRejectedValueOnce(new Error("public profile request failed (500)"))
		await expect(loadPublicProfile("enp_1")).rejects.toThrow(/500/)
		expect(state.store.size).toBe(0)
	})

	it("answers a malformed id without touching the cache or the backend", async () => {
		expect(await loadPublicProfile("a/b")).toEqual({ status: "not-found" })
		expect(state.cacheCalls).toHaveLength(0)
		expect(state.fetchPublicProfile).not.toHaveBeenCalled()
	})
})
