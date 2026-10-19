import type { AuthUserCreatedPayload } from "./config.js"

export type AuthGoogleSignUpPayload = {
	user: AuthUserCreatedPayload
	googleIdToken: string
}

export function isGoogleSignUpRequest(path?: string, providerId?: string): boolean {
	return (
		path === "/callback/google" ||
		(path === "/callback/:id" && providerId === "google") ||
		path === "/sign-in/social"
	)
}

/** Captures credentials from the current OAuth request; never looks up saved tokens. */
export class GoogleSignUpTracker {
	private readonly requests = new WeakMap<
		object,
		{ user?: AuthUserCreatedPayload; userId?: string; googleIdToken?: string }
	>()

	markUser(
		context: object,
		path: string | undefined,
		user: AuthUserCreatedPayload,
		providerId?: string
	): void {
		if (!isGoogleSignUpRequest(path, providerId)) return
		this.requests.set(context, { user })
	}

	markAccount(
		context: object,
		account: { userId: string; providerId: string; idToken?: string | null }
	): void {
		const pending = this.requests.get(context)
		if (
			account.providerId === "google" &&
			account.idToken &&
			(!pending?.user || pending.user.id === account.userId)
		) {
			this.requests.set(context, {
				...pending,
				userId: account.userId,
				googleIdToken: account.idToken,
			})
		}
	}

	markFreshToken(context: object, googleIdToken: string): void {
		this.requests.set(context, { ...this.requests.get(context), googleIdToken })
	}

	take(
		context: object,
		sessionUserId?: string,
		sessionUser?: AuthUserCreatedPayload
	): AuthGoogleSignUpPayload | null {
		const pending = this.requests.get(context)
		this.requests.delete(context)
		const user = pending?.user ?? sessionUser
		if (
			!pending?.googleIdToken ||
			!user ||
			user.id !== sessionUserId ||
			(pending.userId && pending.userId !== user.id)
		)
			return null
		return { user, googleIdToken: pending.googleIdToken }
	}
}
