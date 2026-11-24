import type * as React from "react"
import { AlertCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"

/** T-008 §4A.7: each card is a `section` labelled by its title. */
export function SecuritySection({
	id,
	icon,
	title,
	description,
	children,
}: {
	id: string
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	title: string
	description: string
	children: React.ReactNode
}) {
	return (
		<section
			aria-labelledby={`${id}-title`}
			className="bg-card text-card-foreground rounded-xl border p-5 shadow-sm sm:p-6"
		>
			<header className="mb-4 flex items-start gap-3">
				<span className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
					<HugeiconsIcon icon={icon} strokeWidth={2} className="size-4.5" aria-hidden />
				</span>
				<div className="min-w-0">
					<h2 id={`${id}-title`} className="text-base font-semibold">
						{title}
					</h2>
					<p className="text-muted-foreground text-sm">{description}</p>
				</div>
			</header>
			{children}
		</section>
	)
}

export function SecurityCardSkeleton({ label }: { label: string }) {
	return (
		<div aria-busy="true" className="space-y-2">
			<span className="sr-only">{label}</span>
			<Skeleton className="h-5 w-1/2" />
			<Skeleton className="h-9 w-full" />
		</div>
	)
}

/** C-3 red box with Try again (design §4A.5). */
export function SecurityLoadError({ title, onRetry }: { title: string; onRetry: () => void }) {
	return (
		<div
			role="alert"
			className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
		>
			<p className="flex items-center gap-2 font-medium">
				<HugeiconsIcon icon={AlertCircleIcon} strokeWidth={2} aria-hidden />
				{title}
			</p>
			<p className="mt-0.5 pl-6">
				Something went wrong on our side. Your other settings still work.
			</p>
			<Button type="button" variant="outline" size="sm" className="mt-2 ml-6" onClick={onRetry}>
				Try again
			</Button>
		</div>
	)
}

const RELATIVE = new Intl.RelativeTimeFormat("en", { numeric: "auto" })

/** "just now", "5 minutes ago", "2 hours ago", "3 days ago". */
export function formatRelativeShort(iso: string, nowMs: number = Date.now()): string {
	const diffSec = Math.round((new Date(iso).getTime() - nowMs) / 1000)
	const abs = Math.abs(diffSec)
	if (abs < 60) return "just now"
	if (abs < 3600) return RELATIVE.format(Math.round(diffSec / 60), "minute")
	if (abs < 86_400) return RELATIVE.format(Math.round(diffSec / 3600), "hour")
	return RELATIVE.format(Math.round(diffSec / 86_400), "day")
}
