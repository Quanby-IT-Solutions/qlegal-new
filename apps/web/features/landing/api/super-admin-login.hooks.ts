"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { getApiUrl } from "@/core/lib/utils"
import { authClient, platformAuthFetchOptions } from "@/services/better-auth/auth-client"
import { sessionKeys } from "@/features/auth/api/session.hooks"
import { prepareFreshAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"
import { operatorLandingAuthError } from "@/features/landing/lib/operator-landing-auth"
import {
	resolveSuperAdminLandingEmail,
	SUPER_ADMIN_LANDING_EMAIL,
} from "@/features/landing/lib/super-admin-login"

async function syncDevSuperAdminPlatformRole(): Promise<void> {
	const res = await fetch(`${getApiUrl()}/dev/sync-admin-role`, {
		method: "POST",
		credentials: "include",
	})
	if (!res.ok) {
		const text = await res.text().catch(() => "")
		throw new Error(text || "Failed to grant super admin platform role")
	}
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
				fetchOptions: platformAuthFetchOptions(),
			})
			if (!signIn.error) {
				if (email === SUPER_ADMIN_LANDING_EMAIL) {
					await syncDevSuperAdminPlatformRole()
				}
				return signIn
			}

			const signUp = await authClient.signUp.email({
				email,
				password: input.password,
				name: "Super Admin",
				fetchOptions: platformAuthFetchOptions(),
			})
			if (signUp.error) {
				throw operatorLandingAuthError(
					signIn.error,
					signUp.error,
					"Failed to sign in as super admin"
				)
			}

			await prepareFreshAuthSignIn()
			const retry = await authClient.signIn.email({
				email,
				password: input.password,
				fetchOptions: platformAuthFetchOptions(),
			})
			if (retry.error) {
				throw new Error(retry.error.message || "Super admin account created but sign-in failed")
			}
			if (email === SUPER_ADMIN_LANDING_EMAIL) {
				await syncDevSuperAdminPlatformRole()
			}
			return retry
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: sessionKeys.all })
			router.push("/admin")
			router.refresh()
		},
	})
}
