"use client"

import * as React from "react"
import { Cancel01Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

const STORAGE_KEY = "ql-enotarization-ph-notice-dismissed"

export function EnotarizationPhNotice() {
	const [visible, setVisible] = React.useState(false)

	React.useEffect(() => {
		try {
			if (localStorage.getItem(STORAGE_KEY) === "1") return
		} catch {
			// localStorage may be blocked
		}
		setVisible(true)
	}, [])

	const dismiss = React.useCallback(() => {
		try {
			localStorage.setItem(STORAGE_KEY, "1")
		} catch {
			// ignore
		}
		setVisible(false)
	}, [])

	if (!visible) return null

	return (
		<div
			role="status"
			className={cn(
				"relative rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm dark:border-sky-800 dark:bg-sky-950/40",
				"flex items-start gap-3"
			)}
		>
			<HugeiconsIcon
				icon={InformationCircleIcon}
				strokeWidth={2}
				className="mt-0.5 size-5 shrink-0 text-sky-600 dark:text-sky-400"
			/>
			<div className="min-w-0 space-y-1">
				<p className="font-medium text-sky-900 dark:text-sky-100">
					eNotarization is currently available only in the Philippines
				</p>
				<p className="text-sky-800/80 dark:text-sky-300/80">
					At this time, electronic notarization can only be performed within the Philippines.
					Overseas Filipino Workers (OFWs) and individuals located outside the country are not
					yet able to use this service. We&apos;re working to expand access in the near
					future&nbsp;&mdash; thank you for your patience.
				</p>
			</div>
			<button
				type="button"
				onClick={dismiss}
				aria-label="Dismiss notice"
				className="shrink-0 rounded-md p-1 text-sky-600 transition-colors hover:bg-sky-100 hover:text-sky-800 dark:text-sky-400 dark:hover:bg-sky-900 dark:hover:text-sky-200"
			>
				<HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-4" />
			</button>
		</div>
	)
}
