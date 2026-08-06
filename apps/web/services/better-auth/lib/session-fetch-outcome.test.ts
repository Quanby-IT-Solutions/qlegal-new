import { describe, expect, it } from "vitest"

import {
	classifySessionHttpResponse,
	parseSessionPayload,
	unreachableSessionOutcome,
} from "@/services/better-auth/lib/session-fetch-outcome"

const sessionUser = {
	session: { id: "s1", token: "t1", userId: "u1", expiresAt: new Date() },
	user: {
		id: "u1",
		email: "a@b.com",
		name: "A",
		emailVerified: true,
		createdAt: new Date(),
		updatedAt: new Date(),
	},
}

describe("classifySessionHttpResponse", () => {
	it("treats 401/403 as unauthenticated even when a cookie was sent", () => {
		expect(classifySessionHttpResponse(401, null)).toEqual({ kind: "unauthenticated" })
		expect(classifySessionHttpResponse(403, null)).toEqual({ kind: "unauthenticated" })
	})

	it("treats empty/null session payload as unauthenticated", () => {
		expect(classifySessionHttpResponse(200, { session: null, user: null })).toEqual({
			kind: "unauthenticated",
		})
		expect(classifySessionHttpResponse(200, {})).toEqual({ kind: "unauthenticated" })
	})

	it("returns authenticated when user is present", () => {
		const result = classifySessionHttpResponse(200, sessionUser)
		expect(result).toEqual({ kind: "authenticated", session: sessionUser })
	})

	it("retries on transient outages", () => {
		expect(classifySessionHttpResponse(503, null)).toBe("retry")
		expect(classifySessionHttpResponse(429, null)).toBe("retry")
		expect(classifySessionHttpResponse(425, null)).toBe("retry")
	})

	it("does not treat non-retryable client errors as recoverable", () => {
		expect(classifySessionHttpResponse(404, null)).toEqual({ kind: "unauthenticated" })
	})
})

describe("parseSessionPayload", () => {
	it("rejects null session", () => {
		expect(parseSessionPayload({ session: null, user: sessionUser.user })).toBeNull()
	})
})

describe("unreachableSessionOutcome", () => {
	it("marks exhausted retries as unreachable", () => {
		expect(unreachableSessionOutcome()).toEqual({ kind: "unreachable" })
	})
})
