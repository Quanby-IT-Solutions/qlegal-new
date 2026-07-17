"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { useNextStep } from "nextstepjs"

import { hasCompletedTour, markTourCompleted } from "@/features/guided-tours/lib/tour-completion"
import { CLIENT_DASHBOARD_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"

/**
 * Auto-starts the client dashboard sidebar tour the first time a client lands on
 * `/dashboard`. It only fires once the first sidebar anchor is actually present
 * and visible in the DOM, so it stays dormant on the mobile off-canvas sidebar or
 * the top-nav layout where those anchors don't exist.
 */
export function ClientDashboardTourLauncher() {
	const pathname = usePathname()
	const { startNextStep } = useNextStep()
	const startedRef = React.useRef(false)

	React.useEffect(() => {
		if (pathname !== "/dashboard") return
		if (hasCompletedTour(CLIENT_DASHBOARD_TOUR)) return
		if (startedRef.current) return

		let attempts = 0
		const interval = window.setInterval(() => {
			attempts += 1

			const anchor = document.getElementById(tourAnchors.sidebarDashboard)
			const isVisible = anchor !== null && anchor.getClientRects().length > 0

			if (isVisible) {
				window.clearInterval(interval)
				startedRef.current = true
				// Mark as seen the moment it auto-starts so it never re-launches on a
				// later login, even if the user dismisses it without pressing Skip/Done
				// (navigating away, refreshing, pressing Escape, etc.). The header
				// "Portal guide" button still replays it on demand (it resets the flag).
				markTourCompleted(CLIENT_DASHBOARD_TOUR)
				startNextStep(CLIENT_DASHBOARD_TOUR)
				return
			}

			// Give the sidebar a moment to mount; bail out if it never appears
			// (e.g. mobile off-canvas sidebar or top-nav layout).
			if (attempts >= 6) {
				window.clearInterval(interval)
			}
		}, 350)

		return () => window.clearInterval(interval)
	}, [pathname, startNextStep])

	return null
}
