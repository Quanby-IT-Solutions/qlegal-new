import { describe, expect, it } from "vitest"

import {
	isLiveKitJoinTokenFresh,
	liveKitTokenRefreshDelayMs,
	readLiveKitJwtExpiresAtMs,
} from "./livekit-token-expiry"

function jwtWithExp(expSeconds: number): string {
	const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url")
	const payload = Buffer.from(JSON.stringify({ exp: expSeconds })).toString("base64url")
	return `${header}.${payload}.sig`
}

describe("livekit-token-expiry", () => {
	it("reads exp from a JWT", () => {
		expect(readLiveKitJwtExpiresAtMs(jwtWithExp(1_700_000_000))).toBe(1_700_000_000_000)
	})

	it("treats non-JWT tokens as fresh", () => {
		expect(isLiveKitJoinTokenFresh("load-test.abc.mock")).toBe(true)
		expect(liveKitTokenRefreshDelayMs("load-test.abc.mock")).toBeNull()
	})

	it("rejects tokens past the minimum remaining window", () => {
		const nowMs = 1_700_000_000_000
		const token = jwtWithExp(Math.floor((nowMs + 30_000) / 1000))
		expect(isLiveKitJoinTokenFresh(token, nowMs)).toBe(false)
	})

	it("schedules refresh before expiry", () => {
		const nowMs = 1_700_000_000_000
		const token = jwtWithExp(Math.floor((nowMs + 20 * 60_000) / 1000))
		expect(liveKitTokenRefreshDelayMs(token, nowMs, 5 * 60_000)).toBe(15 * 60_000)
	})
})
