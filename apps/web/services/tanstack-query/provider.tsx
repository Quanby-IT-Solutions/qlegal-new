"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import {
	dehydrate,
	HydrationBoundary,
	QueryClientProvider,
	type QueryClient,
} from "@tanstack/react-query"

import { MaintenanceCacheSyncListener } from "@/core/lib/maintenance-cache-sync"
import { env } from "@/env"

import { getQueryClient } from "./query-client"

const ReactQueryDevtools = dynamic(
	() => import("@tanstack/react-query-devtools").then(m => m.ReactQueryDevtools),
	{ ssr: false }
)

export function QueryProvider({ children }: Readonly<{ children: React.ReactNode }>) {
	const [mounted, setMounted] = React.useState(false)
	const queryClient = getQueryClient()

	React.useEffect(() => {
		setMounted(true)
	}, [])

	return (
		<QueryClientProvider client={queryClient}>
			<MaintenanceCacheSyncListener />
			{children}
			{env.NODE_ENV === "development" && mounted ? <ReactQueryDevtools /> : null}
		</QueryClientProvider>
	)
}

interface HydrateClientProps {
	children: React.ReactNode
	client: QueryClient
}

/**
 * Wraps children with HydrationBoundary so dehydrated state from the given QueryClient
 * is hydrated on the client. Use from server components after prefetching.
 */
export function HydrateClient({ children, client }: HydrateClientProps) {
	return <HydrationBoundary state={dehydrate(client)}>{children}</HydrationBoundary>
}
