import { describe, expect, it } from "vitest"

import { isProfileChatReturn, sanitizePostLoginRedirect } from "./post-login-redirect"

describe("sanitizePostLoginRedirect with a public profile path", () => {
	it("passes /u/{id}?action=… through unchanged, also when it arrives URL-encoded", () => {
		const path = "/u/enp_1?action=book&purpose=consultation&slot=2026-11-17T02:00:00.000Z"
		expect(sanitizePostLoginRedirect(path)).toBe(path)
		// The sanitiser decodes the value first; an encoded slot colon comes back as a plain colon,
		// which the page reads the same way.
		expect(
			sanitizePostLoginRedirect(
				"/u/enp_1?action=book&purpose=consultation&slot=2026-11-17T02%3A00%3A00.000Z"
			)
		).toBe(path)
		expect(sanitizePostLoginRedirect(encodeURIComponent("/u/enp_1?action=message"))).toBe(
			"/u/enp_1?action=message"
		)
	})
	it("still refuses off-site targets", () => {
		expect(sanitizePostLoginRedirect("//evil.example/u/x?action=message")).toBeNull()
		expect(sanitizePostLoginRedirect("https://evil.example/u/x?action=message")).toBeNull()
	})
})

describe("isProfileChatReturn", () => {
	it("keeps the existing chat returns", () => {
		expect(isProfileChatReturn("/consultation?chat=enp_1")).toBe(true)
		expect(isProfileChatReturn("/qchat?with=enp_1")).toBe(true)
		expect(isProfileChatReturn("/consultation")).toBe(false)
	})

	it("treats a public profile Message or Book return as one to protect", () => {
		expect(isProfileChatReturn("/u/enp_1?action=message")).toBe(true)
		expect(isProfileChatReturn("/u/enp_1?action=book&purpose=notarization&slot=x")).toBe(true)
	})

	it("does not protect a plain public profile visit or an unknown action", () => {
		expect(isProfileChatReturn("/u/enp_1")).toBe(false)
		expect(isProfileChatReturn("/u/enp_1?purpose=consultation")).toBe(false)
		expect(isProfileChatReturn("/u/enp_1?action=delete")).toBe(false)
	})

	it("only matches /u/{id}, not look-alikes", () => {
		expect(isProfileChatReturn("/u/?action=message")).toBe(false)
		expect(isProfileChatReturn("/u/a/b?action=message")).toBe(false)
		expect(isProfileChatReturn("/user/enp_1?action=message")).toBe(false)
		expect(isProfileChatReturn("/x/u/enp_1?action=message")).toBe(false)
	})
})
