import { beforeEach, describe, expect, it } from "vitest"

import {
	REMEMBERED_SIGNUP_CHANNEL_KEY,
	channelAwareLoginHref,
	loginHrefForSignupChannel,
	logoutLoginHref,
	readRememberedSignupChannel,
	rememberSignupChannel,
	signupChannelFromBootstrapCache,
} from "./logout-channel"

function cacheOf(...entries: Array<{ queryKey: unknown[]; data: unknown }>) {
	return {
		getQueryCache: () => ({
			getAll: () => entries.map(e => ({ queryKey: e.queryKey, state: { data: e.data } })),
		}),
	}
}

describe("loginHrefForSignupChannel", () => {
	it.each([
		["juannotaryo", "/juannotaryo#/auth"],
		["prc", "/prc#/auth"],
		["dfa", "/dfa#/auth"],
		[" DFA ", "/dfa#/auth"],
	])("sends a %s account to its channel sign-in page", (channel, href) => {
		expect(loginHrefForSignupChannel(channel)).toBe(href)
	})

	it.each([null, undefined, "", "partner:x", 7])("sends untagged/unknown %s to /login", value => {
		expect(loginHrefForSignupChannel(value)).toBe("/login")
	})
})

describe("logoutLoginHref", () => {
	beforeEach(() => localStorage.clear())

	it("uses the live bootstrap channel and remembers it", () => {
		expect(logoutLoginHref("dfa")).toBe("/dfa#/auth")
		expect(readRememberedSignupChannel()).toBe("dfa")
	})

	it("forgets an earlier channel when the live account is untagged", () => {
		rememberSignupChannel("prc")
		expect(logoutLoginHref(null)).toBe("/login")
		expect(readRememberedSignupChannel()).toBeNull()
	})

	it("falls back to the remembered channel when the bootstrap is not loaded", () => {
		rememberSignupChannel("juannotaryo")
		expect(logoutLoginHref(undefined)).toBe("/juannotaryo#/auth")
	})

	it("goes to /login when nothing is known", () => {
		expect(logoutLoginHref(undefined)).toBe("/login")
	})
})

describe("rememberSignupChannel", () => {
	beforeEach(() => localStorage.clear())

	it("ignores unknown values and undefined", () => {
		rememberSignupChannel("dfa")
		rememberSignupChannel(undefined)
		expect(localStorage.getItem(REMEMBERED_SIGNUP_CHANNEL_KEY)).toBe("dfa")
		rememberSignupChannel("evil")
		expect(readRememberedSignupChannel()).toBeNull()
	})
})

describe("channelAwareLoginHref", () => {
	beforeEach(() => localStorage.clear())

	it("keeps the redirect param when moving to the channel page", () => {
		rememberSignupChannel("prc")
		expect(channelAwareLoginHref("/login?redirect=%2Fappointments%2F1")).toBe(
			"/prc#/auth?redirect=%2Fappointments%2F1"
		)
	})

	it("leaves /login alone for untagged users", () => {
		expect(channelAwareLoginHref("/login?redirect=%2Fdashboard")).toBe(
			"/login?redirect=%2Fdashboard"
		)
	})

	it("does not touch warehouse or sales sign-in pages", () => {
		rememberSignupChannel("dfa")
		expect(channelAwareLoginHref("/warehouse/signin?redirect=%2Fwarehouse")).toBe(
			"/warehouse/signin?redirect=%2Fwarehouse"
		)
	})
})

describe("signupChannelFromBootstrapCache", () => {
	it("reads signupChannel from the cached bootstrap query", () => {
		const cache = cacheOf(
			{ queryKey: [["session"]], data: { user: {} } },
			{ queryKey: [["authProfile", "bootstrap"], { type: "query" }], data: { signupChannel: "dfa" } }
		)
		expect(signupChannelFromBootstrapCache(cache)).toBe("dfa")
	})

	it("returns null for a cached but untagged account", () => {
		const cache = cacheOf({ queryKey: [["authProfile", "bootstrap"]], data: { signupChannel: null } })
		expect(signupChannelFromBootstrapCache(cache)).toBeNull()
	})

	it("returns undefined when no bootstrap is cached or it has no signupChannel", () => {
		expect(signupChannelFromBootstrapCache(cacheOf())).toBeUndefined()
		expect(
			signupChannelFromBootstrapCache(cacheOf({ queryKey: [["authProfile", "bootstrap"]], data: { id: "u1" } }))
		).toBeUndefined()
	})
})