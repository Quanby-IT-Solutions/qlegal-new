"use client"

import * as React from "react"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { persistPhNoticeHidden, PH_NOTICE_COOKIE } from "@/core/lib/ph-notice-preference"
import { cn } from "@/core/lib/utils"

export function EnotarizationPhNotice({
	initiallyHidden = false,
	compact = false,
	className,
}: {
	initiallyHidden?: boolean
	/** Smaller, lower-weight presentation so the banner doesn't outweigh page headings. */
	compact?: boolean
	className?: string
}) {
	const [hidden, setHidden] = React.useState(initiallyHidden)

	React.useEffect(() => {
		try {
			const stored = localStorage.getItem(PH_NOTICE_COOKIE)
			if (stored === "hidden" || stored === "shown") setHidden(stored === "hidden")
		} catch {
			// Keep the server value when storage is unavailable.
		}
	}, [])

	function setNoticeHidden(next: boolean) {
		setHidden(next)
		persistPhNoticeHidden(next)
	}

	if (hidden) {
		return (
			<div className={cn("flex justify-end", className)}>
				<Button type="button" variant="outline" size="sm" onClick={() => setNoticeHidden(false)}>
					Show banner
				</Button>
			</div>
		)
	}
	return (
		<div
			role="status"
			className={cn(
				"flex items-start gap-3 rounded-lg border border-sky-200 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/40",
				compact ? "gap-2 px-3 py-2 text-xs sm:text-sm" : "px-4 py-3 text-sm",
				className
			)}
		>
			<HugeiconsIcon
				icon={InformationCircleIcon}
				strokeWidth={2}
				className={cn(
					"mt-0.5 shrink-0 text-sky-700 dark:text-sky-400",
					compact ? "size-4" : "size-5"
				)}
			/>
			<div className={cn("min-w-0 flex-1", compact ? "space-y-0.5" : "space-y-1")}>
				<p className="font-medium text-sky-900 dark:text-sky-100">
					eNotarization is currently available only in the Philippines
				</p>
				<p className={cn("text-sky-800 dark:text-sky-200", compact && "text-xs leading-snug")}>
					At this time, electronic notarization can only be performed within the Philippines.
					Overseas Filipino Workers (OFWs) and individuals located outside the country are not yet
					able to use this service. We&apos;re working to expand access in the near future — thank
					you for your patience.
				</p>
			</div>
			<Button
				type="button"
				variant="ghost"
				size="sm"
				className={cn("shrink-0", compact && "h-7 px-2 text-xs")}
				onClick={() => setNoticeHidden(true)}
			>
				Hide
			</Button>
		</div>
	)
}
