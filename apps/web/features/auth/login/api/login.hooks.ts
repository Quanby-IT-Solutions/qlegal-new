"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { sessionKeys } from "@/features/auth/api/session.hooks"
import {
	ensureGuestAuthOrNavigate,
	navigateToEmailVerification,
	navigateToMfa,
} from "@/features/auth/lib/navigate-after-auth"
import {
	isEmailNotVerifiedAuthError,
	savePendingEmailVerification,
} from "@/features/auth/lib/pending-email-verification"
import { prepareFreshAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"

import type { Login } from "./login.schema"

export function useLoginMutation(options?: { postAuthRedirectPath?: string | null }) {
	const router = useRouter()
	const queryClient = useQueryClient()
	const postAuthRedirectPath = options?.postAuthRedirectPath

	return useMutation({
		mutationFn: async (data: Login) => {
			const canSignIn = await ensureGuestAuthOrNavigate(router, postAuthRedirectPath)
			if (!canSignIn) return { skipped: true as const }

			await prepareFreshAuthSignIn()
			const result = await authClient.signIn.email(data)
			if (result.error) {
				if (isEmailNotVerifiedAuthError(result.error)) {
					savePendingEmailVerification(data.email)
					await navigateToEmailVerification(router, { documentReload: true })
					return { skipped: true as const, emailVerificationRequired: true as const }
				}
				throw new Error(result.error.message || "Failed to sign in")
			}
			return result
		},
		onSuccess: async result => {
			if ("skipped" in result && result.skipped) return

			queryClient.removeQueries()
			await queryClient.invalidateQueries({ queryKey: sessionKeys.all })
			// Trigger email MFA OTP on every login (best-effort; no-op when MFA is off).
			try {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI inference gap
				await (orpcClient as any).emailMfa.requestOtp()
			} catch {
				// Ignore; /mfa page can request if needed.
			}
			await navigateToMfa(router, postAuthRedirectPath, { documentReload: true })
		},
	})
}
