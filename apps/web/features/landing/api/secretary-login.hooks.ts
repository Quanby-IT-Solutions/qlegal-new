"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { getApiUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { sessionKeys } from "@/features/auth/api/session.hooks"
import {
	resolveSecretaryLandingEmail,
	SECRETARY_LANDING_EMAIL,
} from "@/features/landing/lib/secretary-login"

async function syncDevSecretaryPlatformRole(): Promise<void> {
	const res = await fetch(`${getApiUrl()}/dev/sync-admin-role`, {
		method: "POST",
		credentials: "include",
	})
	if (!res.ok) {
		const text = await res.text().catch(() => "")
		throw new Error(text || "Failed to grant secretary platform role")
	}
}

export function useSecretaryLandingLoginMutation() {
	const router = useRouter()
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (input: { username: string; password: string }) => {
			const email = resolveSecretaryLandingEmail(input.username)
			const signIn = await authClient.signIn.email({
				email,
				password: input.password,
			})
			if (!signIn.error) {
				if (email === SECRETARY_LANDING_EMAIL) {
					await syncDevSecretaryPlatformRole()
				}
				return signIn
			}

			const signUp = await authClient.signUp.email({
				email,
				password: input.password,
				name: "Secretary",
			})
			if (signUp.error) {
				throw new Error(
					signUp.error.message || signIn.error.message || "Failed to sign in as secretary"
				)
			}

			const retry = await authClient.signIn.email({ email, password: input.password })
			if (retry.error) {
				throw new Error(retry.error.message || "Secretary account created but sign-in failed")
			}
			if (email === SECRETARY_LANDING_EMAIL) {
				await syncDevSecretaryPlatformRole()
			}
			return retry
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: sessionKeys.all })
			router.push("/secretary")
			router.refresh()
		},
	})
}
