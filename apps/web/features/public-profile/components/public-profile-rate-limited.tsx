import Link from "next/link"
import { Clock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { Card } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"

export const RATE_LIMITED_TITLE = "Too many requests"
export const RATE_LIMITED_MESSAGE = "Too many requests, try again shortly."

/**
 * Shown when the backend refused this visitor's address (429). It says nothing about the
 * professional: the page may exist or not, we simply did not look.
 */
export function PublicProfileRateLimited({ retryHref }: { retryHref: string }) {
	return (
		<main className="mx-auto w-full max-w-xl px-4 pt-32 pb-16 sm:px-6">
			<Card className="items-center gap-4 px-6 py-10 text-center">
				<div className="bg-muted text-muted-foreground flex size-14 items-center justify-center rounded-2xl">
					<HugeiconsIcon icon={Clock01Icon} size={28} aria-hidden="true" />
				</div>
				<h1 className="text-xl font-bold">{RATE_LIMITED_TITLE}</h1>
				<p role="status" className="text-muted-foreground max-w-sm text-sm">
					{RATE_LIMITED_MESSAGE} Wait a minute, then reload this page.
				</p>
				<div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
					<Link href={retryHref} className={cn(buttonVariants(), "h-11 px-5")}>
						Try again
					</Link>
					<Link href="/" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5")}>
						Go to home
					</Link>
				</div>
			</Card>
		</main>
	)
}
