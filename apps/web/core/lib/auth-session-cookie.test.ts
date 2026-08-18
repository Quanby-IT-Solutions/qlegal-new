import { describe, expect, it } from "vitest"

import { hasLikelyAuthSessionCookie, isAuthSessionCookieName } from "./auth-session-cookie"

describe("isAuthSessionCookieName", () => {
	it("recognizes underscore, hyphen, chunked, and __Secure- session cookies", () => {
		expect(isAuthSessionCookieName("better-auth.session_token")).toBe(true)
		expect(isAuthSessionCookieName("__Secure-better-auth.session_token")).toBe(true)
		expect(isAuthSessionCookieName("__Secure-better-auth.session-token.0")).toBe(true)
		expect(isAuthSessionCookieName("__Secure-better-auth.session-token.1")).toBe(true)
		expect(isAuthSessionCookieName("better-auth.session_data")).toBe(true)
		expect(isAuthSessionCookieName("__Secure-better-auth.state")).toBe(false)
		expect(isAuthSessionCookieName("sidebar_state")).toBe(false)
	})
})

describe("hasLikelyAuthSessionCookie", () => {
	it("detects chunked host cookies even when a parent-domain leftover is also present", () => {
		expect(
			hasLikelyAuthSessionCookie(
				"__Secure-better-auth.session-token.0=abc; better-auth.session_token=old"
			)
		).toBe(true)
	})

	it("ignores OAuth state leftovers that are not a session", () => {
		expect(
			hasLikelyAuthSessionCookie(
				"__Secure-better-auth.state=one; __Secure-better-auth.state=two"
			)
		).toBe(false)
	})
})
