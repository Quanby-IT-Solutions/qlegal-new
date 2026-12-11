"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { sessionKeys } from "@/features/auth/api/session.hooks"
import { betterAuthError } from "@/features/auth/lib/better-auth-error"
import { completeProvisionedSubOrgAdminSignup } from "@/features/auth/lib/complete-provisioned-sub-org-admin-signup"
import { ensureGuestAuthOrNavigate, navigateToMfa } from "@/features/auth/lib/navigate-after-auth"
import { partnerSignUpFetchOptions } from "@/features/partner-connect/lib/partner-referral"

import type { BusinessRegister } from "./business-register.schema"
import { normalizeRegisterMobile } from "./register-mobile"

export function useBusinessRegisterMutation(options?: { postAuthRedirectPath?: string | null }) {
	const router = useRouter()
	const queryClient = useQueryClient()
	const postAuthRedirectPath = options?.postAuthRedirectPath

	return useMutation({
		mutationFn: async (data: BusinessRegister) => {
			const canSignUp = await ensureGuestAuthOrNavigate(router, postAuthRedirectPath)
			if (!canSignUp) return { skipped: true as const }

			const name = `${data.firstName.trim()} ${data.lastName.trim()}`.trim()
			const email = data.email.trim()
			const phoneE164 = normalizeRegisterMobile(data.mobileNumber)
			const fetchOptions = partnerSignUpFetchOptions()
			const signUpBody = {
				name,
				email,
				password: data.password,
				mobileNumber: data.mobileNumber.trim(),
				...(fetchOptions ? { fetchOptions } : {}),
			}
			const result = await authClient.signUp.email(signUpBody)
			if (result.error) {
				const completed = await completeProvisionedSubOrgAdminSignup({
					email,
					password: data.password,
					name,
					signUpError: result.error,
				})
				if (!completed) {
					throw betterAuthError(result.error, "Failed to sign up")
				}
			}

			try {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				await (orpcClient as any).authProfile.update({
					firstName: data.firstName.trim(),
					lastName: data.lastName.trim(),
					organization: data.businessName.trim(),
					phone: phoneE164,
				})
			} catch {
				// Best-effort — account is already created.
			}

			return result.error
				? { data: { user: { id: "provisioned-sub-org-admin" } }, error: null }
				: result
		},
		onSuccess: async result => {
			if ("skipped" in result && result.skipped) return

			queryClient.removeQueries()
			await queryClient.invalidateQueries({ queryKey: sessionKeys.all })
			try {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				await (orpcClient as any).authProfile.acceptTerms()
			} catch {
				// Best-effort
			}
			try {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				await (orpcClient as any).emailMfa.requestOtp()
			} catch {
				// Ignore
			}
			await navigateToMfa(router, postAuthRedirectPath, { documentReload: true })
		},
	})
}
