"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { useNextStep } from "nextstepjs"

import { hasCompletedTour, markTourCompleted } from "@/features/guided-tours/lib/tour-completion"
import { BOOK_NOTARIZATION_TOUR } from "@/features/guided-tours/lib/tour-ids"

/**
 * Auto-starts the book-notarization tour the first time a client lands on
 * `/book-appointments`. Marked complete as soon as it starts so it never
 * re-launches after dismiss/refresh/navigate-away (header Guides menu still
 * replays on demand via reset).
 */
export function BookNotarizationTourLauncher() {
	const pathname = usePathname()
	const { startNextStep } = useNextStep()
	const startedRef = React.useRef(false)

	React.useEffect(() => {
		if (pathname !== "/book-appointments") return
		if (hasCompletedTour(BOOK_NOTARIZATION_TOUR)) return
		if (startedRef.current) return

		startedRef.current = true
		const timer = window.setTimeout(() => {
			// Same pattern as ClientDashboardTourLauncher: persist before start so
			// abandoning mid-tour (Escape, refresh, route change) cannot re-trigger it.
			markTourCompleted(BOOK_NOTARIZATION_TOUR)
			startNextStep(BOOK_NOTARIZATION_TOUR)
		}, 700)

		return () => window.clearTimeout(timer)
	}, [pathname, startNextStep])

	return null
}
