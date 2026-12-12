import { afterEach, describe, expect, it, vi } from "vitest"

import { clearAuthLifecycleHandlers, createAuth } from "./config.js"
import { normalizeEmailSignUpMobile, requireEmailSignUpMobile } from "./email-signup-mobile.js"

vi.mock("better-auth", () => ({ betterAuth: (options: unknown) => options }))
const dbWrites = vi.hoisted(() => ({ sets: [] as Array<Record<string, unknown>> }))

vi.mock("@repo/db/client", () => ({
	createDBClient: () => ({
		update: () => ({
			set: (values: Record<string, unknown>) => {
				dbWrites.sets.push(values)
				return { where: async () => undefined }
			},
		}),
	}),
}))
vi.mock("./claim-pending-sub-org-admin.js", () => ({
	claimPendingSubOrgAdminInvite: async () => undefined,
}))

type CreatedUser = { email: string; name: string; phoneE164?: string }
type HookContext = { path?: string; body?: unknown; params?: { id?: string } }
type BeforeResult = { data: CreatedUser & { emailVerified?: boolean; emailMfaEnabled?: boolean } }
type Options = {
	databaseHooks: {
		user: {
			create: {
				before: (user: CreatedUser, context: HookContext | null) => Promise<BeforeResult>
				after: (user: CreatedUser & { id: string }, context: HookContext | null) => Promise<void>
			}
		}
	}
	plugins: Array<{
		id: string
		hooks?: {
			before: Array<{
				matcher: (context: HookContext) => boolean
				handler: (context: HookContext) => Promise<unknown>
			}>
		}
	}>
}

const user = { email: "person@example.com", name: "Person" }

function authOptions() {
	return createAuth() as unknown as Options
}

function mobilePlugin(auth: Options) {
	const plugin = auth.plugins.find(entry => entry.id === "email-sign-up-mobile")
	if (!plugin?.hooks?.before[0]) throw new Error("email sign-up mobile plugin is not registered")
	return plugin.hooks.before[0]
}

afterEach(() => {
	dbWrites.sets.length = 0
	clearAuthLifecycleHandlers()
})

describe("email sign-up mobile number", () => {
	it("rejects a missing mobile number on the email sign-up API", async () => {
		const hook = mobilePlugin(authOptions())
		expect(hook.matcher({ path: "/sign-up/email" })).toBe(true)
		await expect(hook.handler({ path: "/sign-up/email", body: {} })).rejects.toThrow(
			/contact number is required/i
		)
		await expect(
			hook.handler({ path: "/sign-up/email", body: { mobileNumber: "" } })
		).rejects.toThrow(/contact number is required/i)
		await expect(
			authOptions().databaseHooks.user.create.before(user, { path: "/sign-up/email", body: {} })
		).rejects.toThrow(/contact number is required/i)
	})

	it("rejects an invalid mobile number on the email sign-up API", async () => {
		const hook = mobilePlugin(authOptions())
		await expect(
			hook.handler({ path: "/sign-up/email", body: { mobileNumber: "+14155552671" } })
		).rejects.toThrow(/valid philippine mobile number/i)
		await expect(
			hook.handler({ path: "/sign-up/email", body: { mobileNumber: "08171234567" } })
		).rejects.toThrow(/valid philippine mobile number/i)
		expect(() => requireEmailSignUpMobile({ mobileNumber: "091712345" })).toThrow(
			/valid philippine mobile number/i
		)
	})

	it("saves 09XXXXXXXXX on the user row as +639XXXXXXXXX", async () => {
		const auth = authOptions()
		const result = await auth.databaseHooks.user.create.before(user, {
			path: "/sign-up/email",
			body: { mobileNumber: "09171234567" },
		})
		expect(result.data.phoneE164).toBe("+639171234567")
		expect(result.data.email).toBe(user.email)
		dbWrites.sets.length = 0
		await auth.databaseHooks.user.create.after(
			{ ...user, id: "user-1" },
			{ path: "/sign-up/email", body: { mobileNumber: "09171234567" } }
		)
		expect(dbWrites.sets).toContainEqual(expect.objectContaining({ phoneE164: "+639171234567" }))
		expect(normalizeEmailSignUpMobile({ mobileNumber: "09171234567" })).toBe("+639171234567")
	})

	it("saves +63 9XX XXX XXXX on the user insert as +639XXXXXXXXX", async () => {
		const result = await authOptions().databaseHooks.user.create.before(user, {
			path: "/sign-up/email",
			body: { mobileNumber: "+63 917 123 4567" },
		})
		expect(result.data.phoneE164).toBe("+639171234567")
		expect(normalizeEmailSignUpMobile({ mobileNumber: "639171234567" })).toBe("+639171234567")
		expect(normalizeEmailSignUpMobile({ mobileNumber: "9171234567" })).toBe("+639171234567")
	})

	it("does not require or store a mobile number for Google sign-up", async () => {
		const auth = authOptions()
		const hook = mobilePlugin(auth)
		expect(hook.matcher({ path: "/callback/google" })).toBe(false)
		expect(hook.matcher({ path: "/callback/:id", params: { id: "google" } })).toBe(false)
		expect(hook.matcher({ path: "/sign-in/social" })).toBe(false)
		const created = await auth.databaseHooks.user.create.before(user, {
			path: "/callback/google",
			body: {},
		})
		expect(created.data.phoneE164).toBeUndefined()
		expect(created.data.emailVerified).toBe(true)
		dbWrites.sets.length = 0
		await auth.databaseHooks.user.create.after(
			{ ...user, id: "google-user" },
			{ path: "/callback/google", body: {} }
		)
		expect(dbWrites.sets.some(values => "phoneE164" in values)).toBe(false)
		await expect(hook.handler({ path: "/callback/google", body: {} })).resolves.toBeUndefined()
	})

	it("does not require a mobile number on email sign-in", async () => {
		const hook = mobilePlugin(authOptions())
		expect(hook.matcher({ path: "/sign-in/email" })).toBe(false)
		expect(hook.matcher({ path: "/sign-in/email-otp" })).toBe(false)
		const created = await authOptions().databaseHooks.user.create.before(user, {
			path: "/sign-in/email-otp",
			body: {},
		})
		expect(created.data.phoneE164).toBeUndefined()
	})
})
