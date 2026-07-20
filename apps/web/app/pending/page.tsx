import type { Metadata } from "next"

import { Spinner } from "@/core/components/ui/spinner"

export const metadata: Metadata = {
	title: "Loading…",
}

/**
 * Lightweight same-origin page shown in a pending tab opened synchronously from
 * a click (before an async destination URL resolves). Navigating away from a
 * real HTTP document (instead of a `document.write()` synthetic page) lets the
 * destination SPA boot cleanly on the first try.
 *
 * Route is `/pending` — not `/loading` — because `loading` is a reserved App
 * Router file convention and a root `app/loading/` segment breaks providers.
 */
export default function PendingPage() {
	return (
		<main className="bg-background text-muted-foreground flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
			<Spinner className="size-6" />
			<p className="text-sm" role="status">
				Loading…
			</p>
		</main>
	)
}
