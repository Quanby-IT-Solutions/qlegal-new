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
 */
export async function completeProvisionedSubOrgAdminSignup(input: {
	email: string
	password: string
	name: string
	signUpError: { code?: string | null; message?: string | null } | null
}): Promise<boolean> {
	if (!isUserAlreadyExistsError(input.signUpError)) return false

	try {
		await (
			orpcClient as {
				subOrgAdminInvite: {
					completeSignup: (payload: {
						email: string
						password: string
						name?: string
					}) => Promise<{ ok: true; message: string }>
				}
			}
		).subOrgAdminInvite.completeSignup({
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
