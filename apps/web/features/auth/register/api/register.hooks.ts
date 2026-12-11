"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { sessionKeys } from "@/features/auth/api/session.hooks"
import { betterAuthError } from "@/features/auth/lib/better-auth-error"
import { completeProvisionedSubOrgAdminSignup } from "@/features/auth/lib/complete-provisioned-sub-org-admin-signup"
import { ensureGuestAuthOrNavigate, navigateToMfa } from "@/features/auth/lib/navigate-after-auth"
import {
	signUpRequestHeaders,
	type SignupChannel,
} from "@/features/juannotaryo/lib/juannotaryo-signup"
import { partnerSignUpFetchOptions } from "@/features/partner-connect/lib/partner-referral"

import { normalizeRegisterMobile } from "./register-mobile"
import { composeRegisterDisplayName, type Register } from "./register.schema"

export function useRegisterMutation(options?: {
	postAuthRedirectPath?: string | null
	/**
	 * The front door this sign-up comes from (`juannotaryo` on the JuanNotario page, `prc` on the
	 * PRC page, `dfa` on the DFA page). Sent as a request header on the sign-up itself; the server stores it on
	 * the new account.
	 */
	signupChannel?: SignupChannel
}) {
	const router = useRouter()
	const queryClient = useQueryClient()
	const postAuthRedirectPath = options?.postAuthRedirectPath
	const signupChannel = options?.signupChannel

	return useMutation({
		mutationFn: async (data: Register) => {
			const canSignUp = await ensureGuestAuthOrNavigate(router, postAuthRedirectPath)
			if (!canSignUp) return { skipped: true as const }

			const firstName = data.firstName.trim()
			const middleName = data.middleName?.trim() ?? ""
			const lastName = data.lastName.trim()
			const suffix = data.suffix?.trim() ?? ""
			const name = composeRegisterDisplayName({ firstName, middleName, lastName, suffix })
			const email = data.email.trim()
			const phoneE164 = normalizeRegisterMobile(data.mobileNumber)

			const fetchOptions = signUpRequestHeaders(partnerSignUpFetchOptions(), signupChannel)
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
				await (orpcClient as any).authProfile.ensureClientProfile()
			} catch {
				// Best-effort — account is already created; profile can be completed later.
			}

			// Persist structured name parts (avoid guessing via splitDisplayName).
			// Client profiles have no suffix column — keep it on the display name via lastName when set.
			try {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				await (orpcClient as any).authProfile.update({
					firstName,
					middleName,
					lastName: suffix ? `${lastName} ${suffix}` : lastName,
					phone: phoneE164,
				})
			} catch {
				// Best-effort — name can be corrected on the profile page.
			}

			return result.error
				? { data: { user: { id: "provisioned-sub-org-admin" } }, error: null }
				: result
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
