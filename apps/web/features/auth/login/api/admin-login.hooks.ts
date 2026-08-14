"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { sessionKeys } from "@/features/auth/api/session.hooks"
import { resolveAdminUsernameEmail } from "@/features/auth/lib/admin-username"
import {
	ensureGuestAuthOrNavigate,
	navigateToEmailVerification,
	navigateToMfa,
} from "@/features/auth/lib/navigate-after-auth"
import {
	isEmailNotVerifiedAuthError,
	savePendingEmailVerification,
} from "@/features/auth/lib/pending-email-verification"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { prepareFreshAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"

import type { AdminLogin } from "./admin-login.schema"

export function useAdminLoginMutation() {
	const router = useRouter()
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (data: AdminLogin) => {
			const canSignIn = await ensureGuestAuthOrNavigate(router, "/admin")
			if (!canSignIn) return { skipped: true as const }

			const email = resolveAdminUsernameEmail(data.username)
			if (!email) {
				throw new Error("Invalid username or password.")
			}

			let result: Awaited<ReturnType<typeof authClient.signIn.email>>
			try {
				await prepareFreshAuthSignIn()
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
				if (isEmailNotVerifiedAuthError(result.error)) {
					savePendingEmailVerification(email)
					await navigateToEmailVerification(router, { documentReload: true })
					return { skipped: true as const, emailVerificationRequired: true as const }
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

			// Persist /admin so MFA success lands in the admin app (same as Google admin sign-in).
			savePostLoginRedirect("/admin")

			// Real OTP path only (ATH-2) — never mark MFA verified without OTP.
			try {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI inference gap
				await (orpcClient as any).emailMfa.requestOtp()
			} catch {
				// Ignore; /mfa page can request if needed.
			}
			await navigateToMfa(router, "/admin", { documentReload: true })
		},
	})
}
