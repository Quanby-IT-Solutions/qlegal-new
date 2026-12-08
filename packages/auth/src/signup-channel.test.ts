import { describe, expect, it } from "vitest"

import {
	DFA_SIGNUP_CHANNEL,
	JUANNOTARYO_SIGNUP_CHANNEL,
	PRC_SIGNUP_CHANNEL,
	SIGNUP_CHANNEL_HEADER,
	signupChannelFromOAuthState,
	signupChannelFromRequest,
} from "./signup-channel.js"

function headers(value?: string) {
	const h = new Headers()
	if (value !== undefined) h.set(SIGNUP_CHANNEL_HEADER, value)
	return h
}

describe("signupChannelFromRequest", () => {
	it("tags an email sign-up sent from the JuanNotario page", () => {
		expect(
			signupChannelFromRequest({ path: "/sign-up/email", headers: headers("juannotaryo") })
		).toBe(JUANNOTARYO_SIGNUP_CHANNEL)
		expect(
			signupChannelFromRequest({ path: "/sign-up/email", headers: headers("  JuanNotaryo ") })
		).toBe(JUANNOTARYO_SIGNUP_CHANNEL)
	})

	it("tags an email sign-up sent from the PRC page", () => {
		expect(signupChannelFromRequest({ path: "/sign-up/email", headers: headers("prc") })).toBe(
			PRC_SIGNUP_CHANNEL
		)
		expect(signupChannelFromRequest({ path: "/sign-up/email", headers: headers(" PRC ") })).toBe(
			PRC_SIGNUP_CHANNEL
		)
	})

	it("tags an email sign-up sent from the DFA page", () => {
		expect(signupChannelFromRequest({ path: "/sign-up/email", headers: headers("dfa") })).toBe(
			DFA_SIGNUP_CHANNEL
		)
		expect(signupChannelFromRequest({ path: "/sign-up/email", headers: headers(" DFA ") })).toBe(
			DFA_SIGNUP_CHANNEL
		)
	})

	it("ignores sign-ups without the header or with an unknown value", () => {
		expect(signupChannelFromRequest({ path: "/sign-up/email", headers: headers() })).toBeNull()
		expect(
			signupChannelFromRequest({ path: "/sign-up/email", headers: headers("partner:x") })
		).toBeNull()
		expect(signupChannelFromRequest({ path: "/sign-up/email", headers: null })).toBeNull()
	})

	it.each(["/sign-in/email", "/callback/google", "/sign-in/email-otp", "/admin/create-user"])(
		"never tags %s, even with the header",
		path => {
			expect(signupChannelFromRequest({ path, headers: headers("juannotaryo") })).toBeNull()
			expect(signupChannelFromRequest({ path, headers: headers("prc") })).toBeNull()
			expect(signupChannelFromRequest({ path, headers: headers("dfa") })).toBeNull()
		}
	)

	it("ignores user creation outside a request", () => {
		expect(signupChannelFromRequest(null)).toBeNull()
		expect(signupChannelFromRequest(undefined)).toBeNull()
	})
})

const googleCallback = { path: "/callback/:id", params: { id: "google" } }

describe("signupChannelFromOAuthState", () => {
	it.each([
		["juannotaryo", JUANNOTARYO_SIGNUP_CHANNEL],
		["prc", PRC_SIGNUP_CHANNEL],
		["dfa", DFA_SIGNUP_CHANNEL],
		[" DFA ", DFA_SIGNUP_CHANNEL],
	])("tags a new Google account started with channel %s", (raw, expected) => {
		expect(signupChannelFromOAuthState(googleCallback, { signupChannel: raw })).toBe(expected)
		expect(
			signupChannelFromOAuthState({ path: "/callback/google" }, { signupChannel: raw })
		).toBe(expected)
	})

	it("ignores a Google sign-in without a channel or with an unknown value", () => {
		expect(signupChannelFromOAuthState(googleCallback, { callbackURL: "/oauth/callback" })).toBeNull()
		expect(signupChannelFromOAuthState(googleCallback, { signupChannel: "partner:x" })).toBeNull()
		expect(signupChannelFromOAuthState(googleCallback, { signupChannel: 42 })).toBeNull()
		expect(signupChannelFromOAuthState(googleCallback, null)).toBeNull()
	})

	it.each([
		{ path: "/sign-up/email" },
		{ path: "/sign-in/email" },
		{ path: "/callback/:id", params: { id: "facebook" } },
		{ path: "/admin/create-user" },
	])("never reads the OAuth state outside the Google callback: %o", context => {
		expect(signupChannelFromOAuthState(context, { signupChannel: "dfa" })).toBeNull()
	})

	it("ignores user creation outside a request", () => {
		expect(signupChannelFromOAuthState(null, { signupChannel: "dfa" })).toBeNull()
		expect(signupChannelFromOAuthState(undefined, { signupChannel: "prc" })).toBeNull()
	})
})
