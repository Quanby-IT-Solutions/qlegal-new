"use client"

import { useMutation } from "@tanstack/react-query"

import { authClient } from "@/services/better-auth/auth-client"

export function useResetPasswordMutation() {
	return useMutation({
		mutationFn: async (data: { password: string; token: string }) => {
			const result = await authClient.resetPassword({
				newPassword: data.password,
				token: data.token,
			})
			if (result.error) {
				throw new Error(result.error.message || "Could not reset your password. Please try again.")
			}
			return result
		},
	})
}
