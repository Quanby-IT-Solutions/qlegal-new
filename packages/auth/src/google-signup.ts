import type { AuthUserCreatedPayload } from "./config.js"

export type AuthGoogleSignUpPayload = {
	user: AuthUserCreatedPayload
	googleIdToken: string
}

/** Tracks only accounts created during this OAuth request; never looks up saved tokens. */
export class GoogleSignUpTracker {
	private readonly requests = new WeakMap<
		object,
		{ user: AuthUserCreatedPayload; googleIdToken?: string }
	>()

	markUser(context: object, path: string | undefined, user: AuthUserCreatedPayload): void {
		if (path !== "/callback/google" && path !== "/sign-in/social") return
		this.requests.set(context, { user })
	}

	markAccount(
		context: object,
		account: { userId: string; providerId: string; idToken?: string | null }
	): void {
		const pending = this.requests.get(context)
		if (pending && pending.user.id === account.userId && account.providerId === "google") {
			pending.googleIdToken = account.idToken || undefined
		}
	}

	take(context: object, sessionUserId?: string): AuthGoogleSignUpPayload | null {
		const pending = this.requests.get(context)
		this.requests.delete(context)
		if (!pending?.googleIdToken || pending.user.id !== sessionUserId) return null
		return { user: pending.user, googleIdToken: pending.googleIdToken }
	}
}
