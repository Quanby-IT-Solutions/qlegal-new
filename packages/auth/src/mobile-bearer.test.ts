import { describe, expect, it } from "vitest"

import {
	bearerTokenFromAuthorization,
	cookieValue,
	hasFetchMetadata,
	hasRequestOrigin,
	isMobileAuthClient,
	MOBILE_CLIENT_HEADER,
	MOBILE_CLIENT_VALUE,
	unsignedSessionToken,
	withoutExposedSetAuthToken,
} from "./mobile-bearer.js"

describe("isMobileAuthClient", () => {
	it("accepts the Flutter client's X-Qlegal-Client: mobile header", () => {
		expect(isMobileAuthClient(new Headers({ "X-Qlegal-Client": "mobile" }))).toBe(true)
		expect(isMobileAuthClient({ "X-Qlegal-Client": "mobile" })).toBe(true)
		expect(isMobileAuthClient({ [MOBILE_CLIENT_HEADER]: MOBILE_CLIENT_VALUE })).toBe(true)
	})

	it("rejects a missing, empty, or non-mobile value", () => {
		expect(isMobileAuthClient(undefined)).toBe(false)
		expect(isMobileAuthClient(new Headers())).toBe(false)
		expect(isMobileAuthClient(new Headers({ "X-Qlegal-Client": "web" }))).toBe(false)
		expect(isMobileAuthClient(new Headers({ "X-Qlegal-Platform-Id": "notarioph" }))).toBe(false)
	})

	it("rejects the mobile header when an Origin is also present", () => {
		expect(
			isMobileAuthClient(
				new Headers({ "X-Qlegal-Client": "mobile", "Origin": "http://localhost:3001" })
			)
		).toBe(false)
		expect(
			isMobileAuthClient({ "X-Qlegal-Client": "mobile", "origin": "http://localhost:3001" })
		).toBe(false)
		expect(isMobileAuthClient(new Headers({ "X-Qlegal-Client": "mobile", "Origin": "null" }))).toBe(
			false
		)
	})
})

describe("Sec-Fetch-* (same-origin GET sends no Origin)", () => {
	it("rejects the mobile header when Sec-Fetch-Site or Sec-Fetch-Mode is present", () => {
		expect(
			isMobileAuthClient(
				new Headers({ "X-Qlegal-Client": "mobile", "Sec-Fetch-Site": "same-origin" })
			)
		).toBe(false)
		expect(
			isMobileAuthClient(new Headers({ "X-Qlegal-Client": "mobile", "Sec-Fetch-Mode": "cors" }))
		).toBe(false)
		expect(
			isMobileAuthClient({ "x-qlegal-client": "mobile", "sec-fetch-site": "same-origin" })
		).toBe(false)
	})

	it("still accepts the native shape: header, no Origin, no Sec-Fetch-*", () => {
		expect(isMobileAuthClient(new Headers({ "X-Qlegal-Client": "mobile" }))).toBe(true)
	})

	it("hasFetchMetadata is true only for a non-empty Sec-Fetch-Site or Sec-Fetch-Mode", () => {
		expect(hasFetchMetadata(new Headers({ "Sec-Fetch-Site": "none" }))).toBe(true)
		expect(hasFetchMetadata(new Headers({ "Sec-Fetch-Mode": "navigate" }))).toBe(true)
		expect(hasFetchMetadata(new Headers({ "Sec-Fetch-Dest": "empty" }))).toBe(false)
		expect(hasFetchMetadata(new Headers())).toBe(false)
		expect(hasFetchMetadata(undefined)).toBe(false)
	})
})

describe("hasRequestOrigin", () => {
	it("is true for a non-empty Origin and false when the header is missing", () => {
		expect(hasRequestOrigin(new Headers({ Origin: "http://localhost:3001" }))).toBe(true)
		expect(hasRequestOrigin(new Headers({ Origin: "null" }))).toBe(true)
		expect(hasRequestOrigin(new Headers())).toBe(false)
		expect(hasRequestOrigin(new Headers({ Origin: "  " }))).toBe(false)
	})
})

describe("unsignedSessionToken", () => {
	it("returns the part before the first dot, or the whole value when unsigned", () => {
		expect(unsignedSessionToken("raw.session.signature")).toBe("raw")
		expect(unsignedSessionToken("rawToken")).toBe("rawToken")
		expect(unsignedSessionToken("  raw.sig  ")).toBe("raw")
	})
})

describe("cookieValue", () => {
	it("reads a named cookie, including dotted Better Auth cookie names", () => {
		const header = "better-auth.session_token=raw.sig; Path=/; other=x"
		expect(cookieValue(header, "better-auth.session_token")).toBe("raw.sig")
		expect(cookieValue(header, "other")).toBe("x")
		expect(cookieValue(header, "missing")).toBeUndefined()
	})

	it("URL-decodes the value when it is encoded", () => {
		expect(cookieValue("better-auth.session_token=raw%2Esig", "better-auth.session_token")).toBe(
			"raw.sig"
		)
	})
})

describe("bearerTokenFromAuthorization", () => {
	it("extracts a Bearer token, case-insensitively", () => {
		expect(bearerTokenFromAuthorization("Bearer tok.sig")).toBe("tok.sig")
		expect(bearerTokenFromAuthorization("bearer tok.sig")).toBe("tok.sig")
		expect(bearerTokenFromAuthorization("Basic abc")).toBeUndefined()
		expect(bearerTokenFromAuthorization(null)).toBeUndefined()
	})
})

describe("withoutExposedSetAuthToken", () => {
	it("removes set-auth-token from a CORS expose list", () => {
		expect(withoutExposedSetAuthToken("set-auth-token, Content-Type")).toBe("Content-Type")
		expect(withoutExposedSetAuthToken("set-auth-token")).toBeUndefined()
		expect(withoutExposedSetAuthToken(null)).toBeUndefined()
	})
})
