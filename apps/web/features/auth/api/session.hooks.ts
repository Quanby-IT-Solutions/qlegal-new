"use client"

import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query"

import { isUnauthorizedQueryError } from "@/core/lib/is-unauthorized-query-error"
import { authClient } from "@/services/better-auth/auth-client"
import { destroyQlegalSocket } from "@/services/ws/ws-client"
import { clearBetterAuthBrowserState } from "@/features/auth/lib/clear-better-auth-cookies"

/**
 * Centralized query keys for session-related queries.
 * Use these constants to ensure consistent cache invalidation.
 */
export const sessionKeys = {
	all: ["session"] as const,
}

/**
 * Query hook for fetching the current user session.
 *
 * Session is cached for 5 minutes before becoming stale.
 * Uses Better Auth client which automatically handles cookies.
 *
 * Auth failures return null (logged out). Transient/network errors throw so
 * TanStack can retry without treating a dead cookie as "still recovering".
 */
export const sessionOptions = queryOptions({
	queryKey: sessionKeys.all,
	queryFn: async () => {
		const result = await authClient.getSession()
		if (result.error) {
			if (isUnauthorizedQueryError(result.error)) {
				return null
			}
			throw new Error(result.error.message || "Failed to fetch session")
		}
		return result.data
	},
	staleTime: 5 * 60 * 1000, // 5 minutes
	retry: (failureCount, error) => {
		if (isUnauthorizedQueryError(error)) return false
		return failureCount < 8
	},
	retryDelay: attempt => Math.min(500 * attempt, 3_000),
	refetchOnWindowFocus: true,
	refetchOnReconnect: true,
})

/**
 * Mutation hook for signing out the current user.
 *
 * Invalidates the session query and redirects to home page on success.
 */
export function useSignOutMutation() {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async () => {
			const result = await authClient.signOut()
			if (result.error) {
				// A 401/403 means the server session is already gone — which is the goal
				// state of signing out. onSettled clears local state either way.
				if (isUnauthorizedQueryError(result.error)) {
					return result
				}
				throw Object.assign(new Error(result.error.message || "Failed to sign out"), {
					status: result.error.status,
				})
			}
			return result
		},
		onSettled: () => {
			clearBetterAuthBrowserState()
			destroyQlegalSocket()
			queryClient.clear()
			window.location.replace("/login")
		},
	})
}
