import { describe, expect, it } from "vitest"

import {
	DFA_SIGNUP_CHANNEL,
	JUANNOTARYO_SIGNUP_CHANNEL,
	PRC_SIGNUP_CHANNEL,
	SIGNUP_CHANNEL_HEADER,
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

	it("tags an email sign-up sent from the PRC Notaryo page", () => {
		expect(signupChannelFromRequest({ path: "/sign-up/email", headers: headers("prc") })).toBe(
			PRC_SIGNUP_CHANNEL
		)
		expect(signupChannelFromRequest({ path: "/sign-up/email", headers: headers(" PRC ") })).toBe(
			PRC_SIGNUP_CHANNEL
		)
	})

	it("tags an email sign-up sent from the DFA Notaryo page", () => {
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
