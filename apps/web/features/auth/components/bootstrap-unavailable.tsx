"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Spinner } from "@/core/components/ui/spinner"

/**
 * Authenticated layouts must not treat a null bootstrap (timeout / Nest unreachable)
 * as Access Denied. Periodically refresh until `/profile/bootstrap` succeeds.
 */
export function BootstrapUnavailable({
	message = "Loading your account role…",
}: {
	message?: string
}) {
	const router = useRouter()

	React.useEffect(() => {
		const refresh = () => {
			router.refresh()
		}
		const immediate = window.setTimeout(refresh, 400)
		const interval = window.setInterval(refresh, 2_500)
		return () => {
			window.clearTimeout(immediate)
			window.clearInterval(interval)
		}
	}, [router])

	return (
		<div className="flex min-h-screen flex-col">
			<div className="bg-muted/40 border-b px-4 py-2">
				<div className="mx-auto flex max-w-7xl items-center gap-2 text-sm">
					<Spinner className="size-4" />
					<span className="text-muted-foreground">
						Reconnecting to load your account role…
					</span>
				</div>
			</div>
			<div className="flex flex-1 items-center justify-center p-8">
				<p className="text-muted-foreground text-sm">{message}</p>
			</div>
		</div>
	)
}
