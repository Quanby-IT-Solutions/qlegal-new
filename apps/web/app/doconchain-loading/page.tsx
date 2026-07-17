import type { Metadata } from "next"

import { Spinner } from "@/core/components/ui/spinner"

export const metadata: Metadata = {
	title: "Opening signature plotter…",
}

/**
 * Lightweight same-origin loading page shown in the pending tab that is opened
 * synchronously from the "Open signature plotter" click, before the DocOnChain
 * link resolves. Navigating away from a real HTTP document (instead of a
 * `document.write()` synthetic page) lets the DocOnChain SPA boot cleanly on the
 * first try. See `open-doconchain-plot-window.ts`.
 */
export default function DoconchainLoadingPage() {
	return (
		<main className="bg-background text-muted-foreground flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
			<Spinner className="size-6" />
			<p className="text-sm" role="status">
				Opening signature plotter…
			</p>
		</main>
	)
}
