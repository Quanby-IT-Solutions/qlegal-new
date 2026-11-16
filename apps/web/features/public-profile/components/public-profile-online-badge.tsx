"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"

import { orpcClient } from "@/services/orpc/client"

/** About how often the badge asks again while the tab is visible. */
export const ONLINE_REFETCH_MS = 60_000
/** Up to this much is added to every wait, so tabs opened together do not poll in step. */
export const ONLINE_REFETCH_JITTER_MS = 10_000

const pickInterval = () => ONLINE_REFETCH_MS + Math.floor(Math.random() * ONLINE_REFETCH_JITTER_MS)

/**
 * "Online now", read live from the slim `publicProfile.online` endpoint (one boolean, its own rate
 * limit). The page's profile comes from a shared data cache that may be a minute old and never
 * stores presence, so the visitor's browser asks itself, every minute plus a random offset of up to
 * ten seconds chosen once per tab. It polls only while the tab is visible
 * (no background refetch, none on reconnect or focus), and it hides the badge on any error, a
 * 429 included. The wrapper is always present so a screen reader announces the change politely.
 */
export function PublicProfileOnlineBadge({ id }: { id: string }) {
	// Drawn once per mounted badge, so each open tab keeps its own offset.
	const [intervalMs] = React.useState(pickInterval)
	const query = useQuery({
		queryKey: ["public-profile", "online", id],
		queryFn: () =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC client inference gap vs contract router, as in the appointments hooks
			(orpcClient as any).publicProfile.online({ id }) as Promise<{ isOnline: boolean }>,
		select: result => result.isOnline,
		staleTime: 0,
		gcTime: 0,
		retry: false,
		refetchInterval: intervalMs,
		refetchIntervalInBackground: false,
		refetchOnReconnect: false,
		refetchOnWindowFocus: false,
	})
	const visible = !query.isError && query.data === true
	return (
		<span aria-live="polite" aria-atomic="true">
			{visible ? (
				<span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
					<span
						aria-hidden="true"
						className="size-2 rounded-full bg-emerald-600 dark:bg-emerald-400"
					/>
					Online now
				</span>
			) : null}
		</span>
	)
}
