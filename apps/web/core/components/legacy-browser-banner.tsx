"use client"

import * as React from "react"

import { brand } from "@/core/brand/brand"
import { needsLegacyBrowserNotice } from "@/core/lib/browser-capabilities"
import { cn } from "@/core/lib/utils"

const DISMISS_KEY = "ql-legacy-browser-banner-dismissed"

/**
 * Soft notice for Safari &lt; 15.4 / locked-down WebKit. Does not block login or navigation.
 */
export function LegacyBrowserBanner() {
	const [visible, setVisible] = React.useState(false)

	React.useEffect(() => {
		try {
			if (sessionStorage.getItem(DISMISS_KEY) === "1") return
		} catch {
			// sessionStorage may be blocked; still show once per mount.
		}
		if (needsLegacyBrowserNotice()) setVisible(true)
	}, [])

	const dismiss = React.useCallback(() => {
		try {
			sessionStorage.setItem(DISMISS_KEY, "1")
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
				"border-border bg-muted text-foreground sticky top-0 z-60 border-b px-4 py-2.5 text-sm",
				"flex items-start justify-between gap-3"
			)}
		>
			<p className="min-w-0 leading-snug">
				Your browser is missing features {brand.shortName} needs. Use Safari 15.1+ or open{" "}
				<span className="font-medium">quanbylegal.com</span> in Chrome, Edge, or Firefox.
			</p>
			<button
				type="button"
				onClick={dismiss}
				className="text-muted-foreground hover:text-foreground shrink-0 text-xs font-medium underline-offset-2 hover:underline"
			>
				Dismiss
			</button>
		</div>
	)
}
