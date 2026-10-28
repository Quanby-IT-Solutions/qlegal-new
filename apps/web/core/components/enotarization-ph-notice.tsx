"use client"

import * as React from "react"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { PH_NOTICE_COOKIE, persistPhNoticeHidden } from "@/core/lib/ph-notice-preference"

export function EnotarizationPhNotice({
	initiallyHidden = false,
	className,
}: {
	initiallyHidden?: boolean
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
				"flex items-start gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm dark:border-sky-800 dark:bg-sky-950/40",
				className
			)}
		>
			<HugeiconsIcon
				icon={InformationCircleIcon}
				strokeWidth={2}
				className="mt-0.5 size-5 shrink-0 text-sky-600 dark:text-sky-400"
			/>
			<div className="min-w-0 flex-1 space-y-1">
				<p className="font-medium text-sky-900 dark:text-sky-100">
					eNotarization is currently available only in the Philippines
				</p>
				<p className="text-sky-800/80 dark:text-sky-300/80">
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
				className="shrink-0"
				onClick={() => setNoticeHidden(true)}
			>
				Hide
			</Button>
		</div>
	)
}
