"use client"

import { useQuery } from "@tanstack/react-query"

import { orpcClient } from "@/services/orpc/client"

/** How often the badge asks again while the page stays open. */
const ONLINE_REFETCH_MS = 60_000

/**
 * "Online now", read live. The page's profile comes from a shared data cache that is allowed to be
 * a minute old and never stores presence, so this asks the public endpoint itself, in the
 * visitor's browser, and renders nothing until (and unless) the answer is yes. A failure, a 429 or
 * a slow answer just means no badge.
 */
export function PublicProfileOnlineBadge({ id }: { id: string }) {
	const query = useQuery({
		queryKey: ["public-profile", "online", id],
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC client inference gap vs contract router, as in the appointments hooks
		queryFn: () => (orpcClient as any).publicProfile.get({ id }) as Promise<{ isOnline: boolean }>,
		select: profile => profile.isOnline,
		staleTime: 0,
		gcTime: 0,
		retry: false,
		refetchInterval: ONLINE_REFETCH_MS,
		refetchOnWindowFocus: false,
	})
	if (!query.data) return null
	return (
		<span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
			<span aria-hidden="true" className="size-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
			Online now
		</span>
	)
}
