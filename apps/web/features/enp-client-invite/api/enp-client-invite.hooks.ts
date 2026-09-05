import { useQuery } from "@tanstack/react-query"

import type { EnpClientInviteResolve, EnpClientJoinLink } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useEnpClientJoinLinkQuery(enabled: boolean) {
	return useQuery<EnpClientJoinLink>({
		...api.enpClientInvite.ensureJoinLink.queryOptions({
			staleTime: 5 * 60 * 1000,
			enabled,
		}),
	})
}

export function useEnpClientInviteResolveQuery(token: string | null) {
	return useQuery<EnpClientInviteResolve>({
		...api.enpClientInvite.resolve.queryOptions({
			input: { token: token ?? "" },
			staleTime: 60 * 1000,
			enabled: Boolean(token?.trim()),
		}),
	})
}
