import { createAuthClient } from "better-auth/react"

import { env } from "@/env"

import { getAuthUrl } from "./lib/utils"

function resolveAuthClientBaseURL(): string {
	// Same-origin `/api` so OAuth state cookies match the tab (localhost vs nip.io).
	if (typeof window !== "undefined") {
		const version = (env.NEXT_PUBLIC_API_VERSION || "v1").replace(/^\//, "")
		return `${window.location.origin}/api/${version}/auth`
	}

	return getAuthUrl()
}

/**
 * Better Auth client for React components.
 * Provides hooks like useSession, signIn, signOut, etc.
 *
 * Points to the NestJS backend for auth operations.
 */
export const authClient = createAuthClient({
	baseURL: resolveAuthClientBaseURL(),
	fetchOptions: {
		credentials: "include",
	},
}) as ReturnType<typeof createAuthClient>
