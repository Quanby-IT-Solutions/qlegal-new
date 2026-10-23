"use client"

import * as React from "react"
import { Clock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

function computeRemaining(expiresAt: string): number {
	return Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
}

function formatCountdown(totalSeconds: number): string {
	const m = Math.floor(totalSeconds / 60)
	const s = totalSeconds % 60
	return `${m}:${s.toString().padStart(2, "0")}`
}

export function QuoteExpiryCountdown({
	expiresAt,
	className,
}: {
	expiresAt: string | null | undefined
	className?: string
}) {
	const [remaining, setRemaining] = React.useState<number | null>(null)

	React.useEffect(() => {
		if (!expiresAt) return
		setRemaining(computeRemaining(expiresAt))
		const interval = setInterval(() => {
			const r = computeRemaining(expiresAt)
			setRemaining(r)
			if (r <= 0) clearInterval(interval)
		}, 1000)
		return () => clearInterval(interval)
	}, [expiresAt])

	if (!expiresAt || remaining === null) return null
	if (remaining <= 0) {
		return (
			<span
				className={cn(
					"text-destructive inline-flex items-center gap-1 text-xs font-medium",
					className
				)}
			>
				<HugeiconsIcon icon={Clock01Icon} className="size-3.5" aria-hidden />
				Quote expired
			</span>
		)
	}

	const isUrgent = remaining <= 300

	return (
		<span
			className={cn(
				"inline-flex items-center gap-1 text-xs font-medium",
				isUrgent ? "text-destructive" : "text-muted-foreground",
				className
			)}
		>
			<HugeiconsIcon icon={Clock01Icon} className="size-3.5" aria-hidden />
			{formatCountdown(remaining)} left to pay
		</span>
	)
}
