"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { normalizePhilippineMobile } from "@/core/lib/phone-input"
import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { sessionKeys } from "@/features/auth/api/session.hooks"
import { ensureGuestAuthOrNavigate, navigateToMfa } from "@/features/auth/lib/navigate-after-auth"

import type { Register } from "./register.schema"

export function useRegisterMutation(options?: { postAuthRedirectPath?: string | null }) {
	const router = useRouter()
	const queryClient = useQueryClient()
	const postAuthRedirectPath = options?.postAuthRedirectPath

	return useMutation({
		mutationFn: async (data: Register) => {
			const canSignUp = await ensureGuestAuthOrNavigate(router, postAuthRedirectPath)
			if (!canSignUp) return { skipped: true as const }

			const phone = normalizePhilippineMobile(data.phone)
			if (!phone) {
				throw new Error("Enter a valid Philippine mobile number")
			}

			const result = await authClient.signUp.email({
				name: data.name,
				email: data.email,
				password: data.password,
			})
			if (result.error) {
				throw new Error(result.error.message || "Failed to sign up")
			}

			try {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				await (orpcClient as any).authProfile.ensureClientProfile()
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				await (orpcClient as any).authProfile.update({ phone })
			} catch {
				// Best-effort — account is already created; profile can be completed later.
			}

			return result
		},
		onSuccess: async result => {
			if ("skipped" in result && result.skipped) return

			queryClient.removeQueries()
			await queryClient.invalidateQueries({ queryKey: sessionKeys.all })
			// Record T&C acceptance — user explicitly checked the box before submitting.
			try {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				await (orpcClient as any).authProfile.acceptTerms()
			} catch {
				// Best-effort; the layout gate will catch any users who slip through.
			}
			// Fire-and-forget: request OTP after registration (no-op when MFA is off).
			try {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI inference gap
				await (orpcClient as any).emailMfa.requestOtp()
			} catch {
				// Ignore (e.g. rate limit) — the verify page can request when needed.
			}
			await navigateToMfa(router, postAuthRedirectPath, { documentReload: true })
		},
	})
}
