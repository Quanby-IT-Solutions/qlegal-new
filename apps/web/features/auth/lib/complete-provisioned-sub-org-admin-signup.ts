import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"

function isUserAlreadyExistsError(error: { code?: string | null; message?: string | null } | null) {
	const code = error?.code?.toUpperCase()
	const message = error?.message ?? ""
	return code === "USER_ALREADY_EXISTS" || /user already exists|use another email/i.test(message)
}

/**
 * Sub-org creation reserves the admin email as a `users` row without a password.
 * Normal Better Auth sign-up then fails with "User already exists". When that
 * happens, attach the chosen password to the provisioned account and sign in.
 *
 * T-009 M-A: the server only does this with the emailed invite token (bound to the email, single
 * use). Without one there is nothing to complete; the invite link `/join/sub-org-admin/{token}`
 * is the way in.
 */
export async function completeProvisionedSubOrgAdminSignup(input: {
	email: string
	password: string
	name: string
	inviteToken?: string | null
	signUpError: { code?: string | null; message?: string | null } | null
}): Promise<boolean> {
	if (!isUserAlreadyExistsError(input.signUpError)) return false
	const token = input.inviteToken?.trim()
	if (!token) return false

	try {
		await (
			orpcClient as {
				subOrgAdminInvite: {
					completeSignup: (payload: {
						token: string
						email: string
						password: string
						name?: string
					}) => Promise<{ ok: true; message: string }>
				}
			}
		).subOrgAdminInvite.completeSignup({
			token,
			email: input.email,
			password: input.password,
			name: input.name,
		})
	} catch {
		return false
	}

	const signIn = await authClient.signIn.email({
		email: input.email,
		password: input.password,
	})
	if (signIn.error) {
		throw new Error(signIn.error.message || "Password set, but sign-in failed. Try signing in.")
	}
	return true
}
