import { afterEach, describe, expect, it, vi } from "vitest"

import { clearAuthLifecycleHandlers, createAuth, setAuthLifecycleHandlers } from "./config.js"

vi.mock("better-auth", () => ({ betterAuth: (options: unknown) => options }))
vi.mock("@repo/db/client", () => ({
	createDBClient: () => ({ update: () => ({ set: () => ({ where: async () => undefined }) }) }),
}))
vi.mock("./claim-pending-sub-org-admin.js", () => ({
	claimPendingSubOrgAdminInvite: async () => undefined,
}))

const user = { id: "new-google-user", email: "person@example.com", name: "Person" }
const account = { userId: user.id, providerId: "google", idToken: "fresh-google-token" }
type TestUser = typeof user
type TestAccount = typeof account
type Context = {
	path: string
	params?: { id: string }
	context: {
		newSession?: { user: TestUser; session?: { mfaRequiredAt: Date; mfaVerifiedAt: null } }
	}
}
type Options = {
	databaseHooks: {
		user: { create: { after: (user: TestUser, context: Context) => Promise<void> } }
		account: { create: { after: (account: TestAccount, context: Context) => Promise<void> } }
	}
	plugins: Array<{
		id: string
		hooks?: {
			after: Array<{
				matcher: (context: Context) => boolean
				handler: (context: Context) => Promise<unknown>
			}>
		}
	}>
}

afterEach(clearAuthLifecycleHandlers)
describe("Google signup auth hooks", () => {
	it.each([true, false])(
		"dispatches fresh Google credentials for signup and recovery (new=%s)",
		async isNew => {
			const auth = createAuth() as unknown as Options
			const handler = vi.fn()
			setAuthLifecycleHandlers({ onGoogleSignUp: handler })
			const context: Context = { path: "/callback/:id", params: { id: "google" }, context: {} }
			if (isNew) await auth.databaseHooks.user.create.after(user, context)
			await auth.databaseHooks.account.create.after(account, context)
			context.context.newSession = {
				user,
				session: { mfaRequiredAt: new Date(), mfaVerifiedAt: null },
			}
			const hook = auth.plugins.find(plugin => plugin.id === "google-sign-up-provisioning")!.hooks!
				.after[0]!
			expect(hook.matcher(context)).toBe(true)
			await hook.handler(context)
			await Promise.resolve()
			expect(handler).toHaveBeenCalledTimes(1)
			expect(handler).toHaveBeenCalledWith({ user, googleIdToken: account.idToken })
		}
	)
	it("does not provision if OAuth fails before creating a session", async () => {
		const auth = createAuth() as unknown as Options
		const handler = vi.fn()
		setAuthLifecycleHandlers({ onGoogleSignUp: handler })
		const context: Context = { path: "/callback/google", context: {} }
		await auth.databaseHooks.user.create.after(user, context)
		await auth.databaseHooks.account.create.after(account, context)
		await auth.plugins
			.find(plugin => plugin.id === "google-sign-up-provisioning")!
			.hooks!.after[0]!.handler(context)
		expect(handler).not.toHaveBeenCalled()
	})
})
