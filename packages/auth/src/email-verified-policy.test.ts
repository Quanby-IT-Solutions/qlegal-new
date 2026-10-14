import { readFileSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"

import {
	CLIENT_KIND_HEADER,
	isMobileEmailSignUp,
	resolveNewUserEmailVerified,
} from "./email-verified-policy.js"
import { syncGlobalProfileEmailVerified } from "./global-profile.js"

const mobile = new Headers({ [CLIENT_KIND_HEADER]: "mobile" })

describe("resolveNewUserEmailVerified (PAL-111)", () => {
	it("starts a phone email/password sign-up unverified", () => {
		expect(resolveNewUserEmailVerified({ path: "/sign-up/email", headers: mobile })).toBe(false)
	})

	it("reads the header from context.request.headers too", () => {
		expect(
			resolveNewUserEmailVerified({ path: "/sign-up/email", request: { headers: mobile } })
		).toBe(false)
	})

	it("keeps web / no-header email sign-up verified (unchanged)", () => {
		expect(resolveNewUserEmailVerified({ path: "/sign-up/email", headers: new Headers() })).toBe(
			true
		)
		expect(resolveNewUserEmailVerified({ path: "/sign-up/email" })).toBe(true)
		expect(resolveNewUserEmailVerified(null)).toBe(true)
		expect(
			resolveNewUserEmailVerified({
				path: "/sign-up/email",
				headers: new Headers({ [CLIENT_KIND_HEADER]: "web" }),
			})
		).toBe(true)
	})

	it("keeps Google / social sign-up verified even if the phone header is present", () => {
		expect(resolveNewUserEmailVerified({ path: "/callback/:id", headers: mobile })).toBe(true)
		expect(resolveNewUserEmailVerified({ path: "/sign-in/social", headers: mobile })).toBe(true)
		expect(isMobileEmailSignUp({ path: "/callback/google", headers: mobile })).toBe(false)
	})
})

describe("config.ts wiring (PAL-111)", () => {
	const source = readFileSync(new URL("./config.ts", import.meta.url), "utf8")

	it("stamps emailVerified from the policy in user create before and after, never a literal true", () => {
		expect(source.match(/emailVerified: resolveNewUserEmailVerified\(context\)/g)).toHaveLength(2)
		expect(source).toMatch(/after: async \(user, context\) =>/)
		expect(source).not.toMatch(/^\s*emailVerified: true,$/m)
	})

	it("syncs the global profile after every Better Auth user update", () => {
		expect(source).toMatch(
			/update: \{[\s\S]*?after: async user =>[\s\S]*?syncGlobalProfileEmailVerified\(db, userId\)/
		)
	})
})

describe("syncGlobalProfileEmailVerified", () => {
	it("issues one update on global_profiles keyed through users.global_profile_id", async () => {
		const where = vi.fn(async () => undefined)
		const set = vi.fn((_values: Record<string, unknown>) => ({ where }))
		const update = vi.fn(() => ({ set }))

		await syncGlobalProfileEmailVerified({ update } as never, "user-1")

		expect(update).toHaveBeenCalledTimes(1)
		expect(set).toHaveBeenCalledTimes(1)
		expect(where).toHaveBeenCalledTimes(1)
		const setArg = set.mock.calls[0]![0]
		expect(Object.keys(setArg).sort()).toEqual(["emailVerified", "updatedAt"])
	})
})
