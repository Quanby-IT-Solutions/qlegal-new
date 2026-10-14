"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { authClient } from "@/services/better-auth/auth-client"
import { sessionKeys } from "@/features/auth/api/session.hooks"
import { prepareFreshAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"
import { resolveSuperAdminLandingEmail } from "@/features/landing/lib/super-admin-login"

function invalidOperatorCredentialsError(message: string | null | undefined): Error {
	return new Error(
		/invalid|credential|password|email|user/i.test(message ?? "")
			? "Invalid username or password."
			: message || "Invalid username or password."
	)
}

export function useSuperAdminLandingLoginMutation() {
	const router = useRouter()
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (input: { username: string; password: string }) => {
			const email = resolveSuperAdminLandingEmail(input.username)
			await prepareFreshAuthSignIn()
			const signIn = await authClient.signIn.email({
				email,
				password: input.password,
			})
			if (!signIn.error) {
				return signIn
			}
			throw invalidOperatorCredentialsError(signIn.error.message)
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: sessionKeys.all })
			router.push("/admin")
			router.refresh()
		},
	})
}
