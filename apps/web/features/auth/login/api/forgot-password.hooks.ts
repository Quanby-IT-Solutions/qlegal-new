"use client"

import { useMutation } from "@tanstack/react-query"

import { authClient, platformAuthFetchOptions } from "@/services/better-auth/auth-client"

import type { ForgotPassword } from "./forgot-password.schema"

export const PASSWORD_RESET_REDIRECT_PATH = "/reset-password"

export function useForgotPasswordMutation() {
	return useMutation({
		mutationFn: async (data: ForgotPassword) => {
			const result = await authClient.requestPasswordReset({
				email: data.email,
				redirectTo: PASSWORD_RESET_REDIRECT_PATH,
				fetchOptions: platformAuthFetchOptions(),
			})
			if (result.error) {
				throw new Error(result.error.message || "Could not send a reset email. Please try again.")
			}
			return result
		},
	})
}
