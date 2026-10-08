"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { authClient, platformAuthFetchOptions } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { sessionKeys } from "@/features/auth/api/session.hooks"
import { resolveAccountingUsernameEmail } from "@/features/auth/lib/admin-username"
import { ensureGuestAuthOrNavigate, navigateToMfa } from "@/features/auth/lib/navigate-after-auth"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { prepareFreshAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"

import type { AdminLogin } from "./admin-login.schema"

export function useAccountingLoginMutation() {
	const router = useRouter()
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (data: AdminLogin) => {
			const canSignIn = await ensureGuestAuthOrNavigate(router, "/accounting")
			if (!canSignIn) return { skipped: true as const }

			const email = resolveAccountingUsernameEmail(data.username)
			if (!email) {
				throw new Error("Invalid username or password.")
			}

			let result: Awaited<ReturnType<typeof authClient.signIn.email>>
			try {
				await prepareFreshAuthSignIn()
				result = await authClient.signIn.email({
					email,
					password: data.password,
					fetchOptions: platformAuthFetchOptions(),
				})
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error)
				if (/fetch failed|ECONNREFUSED|Failed to fetch|NetworkError|network/i.test(message)) {
					throw new Error(
						"Cannot reach the auth server. Make sure the backend is running (port 3080)."
					)
				}
				throw new Error(message || "Sign-in failed.")
			}
			if (result.error) {
				const message = result.error.message ?? ""
				if (/fetch failed|ECONNREFUSED|Failed to fetch|NetworkError|network/i.test(message)) {
					throw new Error(
						"Cannot reach the auth server. Make sure the backend is running (port 3080)."
					)
				}
				throw new Error(
					/invalid|credential|password|email|user/i.test(message)
						? "Invalid username or password."
						: message || "Invalid username or password."
				)
			}
			return result
		},
		onSuccess: async result => {
			if ("skipped" in result && result.skipped) return

			queryClient.removeQueries()
			await queryClient.invalidateQueries({ queryKey: sessionKeys.all })

			savePostLoginRedirect("/accounting")

			try {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI inference gap
				await (orpcClient as any).emailMfa.requestOtp()
			} catch {
				// Ignore; /mfa page can request if needed.
			}
			await navigateToMfa(router, "/accounting", { documentReload: true })
		},
	})
}
