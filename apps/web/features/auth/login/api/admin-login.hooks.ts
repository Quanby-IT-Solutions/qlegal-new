"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { getApiUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { sessionKeys } from "@/features/auth/api/session.hooks"
import { resolveAdminUsernameEmail } from "@/features/auth/lib/admin-username"
import { ensureGuestAuthOrNavigate } from "@/features/auth/lib/navigate-after-auth"

import type { AdminLogin } from "./admin-login.schema"

async function verifyAdminSession(): Promise<void> {
	const res = await fetch(`${getApiUrl()}/email/mfa/admin-session/verify`, {
		method: "POST",
		credentials: "include",
	})
	if (!res.ok) {
		throw new Error("Admin access is required.")
	}
}

export function useAdminLoginMutation() {
	const router = useRouter()
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (data: AdminLogin) => {
			const canSignIn = await ensureGuestAuthOrNavigate(router)
			if (!canSignIn) return { skipped: true as const }

			const email = resolveAdminUsernameEmail(data.username)
			if (!email) {
				throw new Error("Invalid username or password.")
			}

			let result: Awaited<ReturnType<typeof authClient.signIn.email>>
			try {
				result = await authClient.signIn.email({
					email,
					password: data.password,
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
			await verifyAdminSession()
			return result
		},
		onSuccess: async result => {
			if ("skipped" in result && result.skipped) return

			queryClient.removeQueries()
			await queryClient.invalidateQueries({ queryKey: sessionKeys.all })
			router.replace("/admin")
			router.refresh()
		},
	})
}
