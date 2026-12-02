import { describe, expect, it } from "vitest"

import {
	peekPostLoginRedirect,
	readPostLoginRedirectFromQuery,
	savePostLoginRedirect,
} from "@/features/auth/lib/post-login-redirect"

import { buildGuestMeetingPath, buildGuestSignupPath } from "./guest-session-url"

describe("invited client signup return", () => {
	it("opens signup first and preserves the exact invitation through storage and switching to login", () => {
		const token = "invite+with/slash=and%escape"
		const invitedPath = buildGuestMeetingPath("appointment-1", token)
		const signup = new URL(buildGuestSignupPath("appointment-1", token), "https://qlegal.test")
		expect(signup.pathname).toBe("/register")
		const redirect = readPostLoginRedirectFromQuery(signup.searchParams)
		expect(redirect).toBe(invitedPath)
		savePostLoginRedirect(redirect!)
		expect(peekPostLoginRedirect()).toBe(invitedPath)
		const login = new URL(`/login?redirect=${encodeURIComponent(redirect!)}`, signup.origin)
		expect(readPostLoginRedirectFromQuery(login.searchParams)).toBe(invitedPath)
		expect(new URL(peekPostLoginRedirect()!, signup.origin).searchParams.get("guest")).toBe(token)
	})
})
