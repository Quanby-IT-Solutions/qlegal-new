import { ENP_ONLINE_TTL_MS, isEnpOnline } from "./enp-presence"

describe("isEnpOnline", () => {
	const now = Date.parse("2026-09-20T05:00:00.000Z")

	it("returns false when lastSeenAt is missing", () => {
		expect(isEnpOnline(null, now)).toBe(false)
		expect(isEnpOnline(undefined, now)).toBe(false)
	})

	it("returns true when within TTL", () => {
		expect(isEnpOnline(new Date(now - ENP_ONLINE_TTL_MS + 1_000), now)).toBe(true)
		expect(isEnpOnline(new Date(now).toISOString(), now)).toBe(true)
	})

	it("returns false when older than TTL", () => {
		expect(isEnpOnline(new Date(now - ENP_ONLINE_TTL_MS - 1), now)).toBe(false)
	})
})
