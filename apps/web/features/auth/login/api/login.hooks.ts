"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { authClient } from "@/services/better-auth/auth-client"
import { sessionKeys } from "@/features/auth/api/session.hooks"
import { navigateAfterAuth } from "@/features/auth/lib/navigate-after-auth"

import type { Login } from "./login.schema"

export function useLoginMutation(options?: { postAuthRedirectPath?: string | null }) {
	const router = useRouter()
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (data: Login) => {
			const result = await authClient.signIn.email(data)
			if (result.error) {
				throw new Error(result.error.message || "Failed to sign in")
			}
			return result
		},
		onSuccess: async () => {
			queryClient.invalidateQueries({ queryKey: sessionKeys.all })
			await navigateAfterAuth(router, options?.postAuthRedirectPath)
		},
	})
}
