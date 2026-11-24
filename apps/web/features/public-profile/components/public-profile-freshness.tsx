"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

/** How often an open, visible profile re-reads its server data (the cache window is 60 s too). */
export const PUBLIC_PROFILE_REFRESH_MS = 60_000

/**
 * Keeps an open `/u` page in step with what the professional may offer (T-007): it re-renders the
 * server page on window focus and every 60 s while the tab is visible, so a revoked ENP's
 * Notarization tab goes away without a reload. It renders nothing and adds no request of its own
 * beyond the page's normal (cached) load. The backend refuses notarization regardless.
 */
export function PublicProfileFreshness() {
	const router = useRouter()

	React.useEffect(() => {
		const refresh = () => {
			if (document.visibilityState === "visible") router.refresh()
		}
		const timer = window.setInterval(refresh, PUBLIC_PROFILE_REFRESH_MS)
		window.addEventListener("focus", refresh)
		document.addEventListener("visibilitychange", refresh)
		return () => {
			window.clearInterval(timer)
			window.removeEventListener("focus", refresh)
			document.removeEventListener("visibilitychange", refresh)
		}
	}, [router])

	return null
}
