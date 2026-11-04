"use client"

import { useEffect } from "react"
import * as Sentry from "@sentry/nextjs"

import { Button } from "@/core/components/ui/button"

/**
 * Root route-segment error boundary. Renders inside the root layout, so themed
 * components are available (unlike global-error.tsx, which replaces the layout).
 */
export default function RootError({
	error,
	retry,
}: {
	error: Error & { digest?: string }
	retry: () => void
}) {
	useEffect(() => {
		Sentry.captureException(error)
	}, [error])

	return (
		<div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-8 text-center">
			<h1 className="text-xl font-semibold">Something went wrong</h1>
			<p className="text-muted-foreground max-w-md text-sm">
				An unexpected error occurred. Our team has been notified — please try again.
			</p>
			<Button variant="outline" onClick={() => retry()}>
				Try again
			</Button>
		</div>
	)
}
