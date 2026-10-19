import { describe, expect, it } from "vitest"

import { GoogleSignUpTracker, isGoogleSignUpRequest } from "./google-signup.js"

const user = { id: "user-1", email: "person@example.com", name: "Person" }
const account = { userId: user.id, providerId: "google", idToken: "fresh-id-token" }

describe("GoogleSignUpTracker", () => {
	it("matches Better Auth callback templates only for Google", () => {
		expect(isGoogleSignUpRequest("/callback/:id", "google")).toBe(true)
		expect(isGoogleSignUpRequest("/callback/:id", "github")).toBe(false)
		expect(isGoogleSignUpRequest("/callback/:id")).toBe(false)
	})
	it.each(["/callback/google", "/sign-in/social"])(
		"captures a new Google signup at %s once",
		path => {
			const tracker = new GoogleSignUpTracker()
			const context = {}
			tracker.markUser(context, path, user)
			tracker.markAccount(context, account)
			expect(tracker.take(context, user.id)).toEqual({ user, googleIdToken: account.idToken })
			expect(tracker.take(context, user.id)).toBeNull()
		}
	)
	it("does not provision returning Google sign-ins or account linking", () => {
		const tracker = new GoogleSignUpTracker()
		const context = {}
		tracker.markAccount(context, account)
		expect(tracker.take(context, user.id)).toBeNull()
	})
	it.each(["/sign-up/email", "/callback/github"])("ignores other registration paths (%s)", path => {
		const tracker = new GoogleSignUpTracker()
		const context = {}
		tracker.markUser(context, path, user)
		tracker.markAccount(context, account)
		expect(tracker.take(context, user.id)).toBeNull()
	})
	it("requires a token and a successful session for the same new user", () => {
		for (const sessionUserId of [undefined, "other-user", user.id]) {
			const tracker = new GoogleSignUpTracker()
			const context = {}
			tracker.markUser(context, "/callback/google", user)
			if (sessionUserId !== user.id) tracker.markAccount(context, account)
			expect(tracker.take(context, sessionUserId)).toBeNull()
		}
	})
	it("keeps concurrent signup requests separate", () => {
		const tracker = new GoogleSignUpTracker()
		const first = {},
			second = {}
		tracker.markUser(first, "/callback/google", user)
		tracker.markUser(second, "/callback/google", { ...user, id: "user-2" })
		tracker.markAccount(second, account)
		tracker.markAccount(first, account)
		expect(tracker.take(second, "user-2")).toBeNull()
		expect(tracker.take(first, user.id)?.googleIdToken).toBe(account.idToken)
	})
})
