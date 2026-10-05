import { createAuthClient } from "better-auth/react"

import { getPlatformId, PLATFORM_ID_HEADER } from "@/core/lib/platform-id"

import { getAuthUrl } from "./lib/utils"

export function platformAuthFetchOptions(): { headers: Record<string, string> } {
	return {
		headers: {
			[PLATFORM_ID_HEADER]: getPlatformId(),
		},
	}
}

/**
 * Better Auth client for React components.
 * Provides hooks like useSession, signIn, signOut, etc.
 *
 * Points to the NestJS backend for auth operations.
 */
export const authClient = createAuthClient({
	baseURL: getAuthUrl(),
	fetchOptions: {
		credentials: "include",
		...platformAuthFetchOptions(),
	},
}) as ReturnType<typeof createAuthClient>
