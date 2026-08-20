"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { useNextStep } from "nextstepjs"

import { hasCompletedTour } from "@/features/guided-tours/lib/tour-completion"
import { NOTARIAL_BOOK_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"

/**
 * Auto-starts the Notarial Book tour the first time an ENP lands on `/registry`.
 * It waits until the first summary tile is actually rendered so the tour never
 * fires against an empty/loading page.
 */
export function NotarialBookTourLauncher() {
	const pathname = usePathname()
	const { startNextStep } = useNextStep()
	const startedRef = React.useRef(false)

	React.useEffect(() => {
		if (pathname !== "/registry") return
		if (hasCompletedTour(NOTARIAL_BOOK_TOUR)) return
		if (startedRef.current) return

		let attempts = 0
		let startTimer: number | undefined
		const interval = window.setInterval(() => {
			attempts += 1

			const anchor = document.getElementById(tourAnchors.notarialBookKpiTotal)
			const isVisible = anchor !== null && anchor.getClientRects().length > 0

			if (isVisible) {
				window.clearInterval(interval)
				startedRef.current = true
				// Defer past the current React commit so NextStep does not setState on
				// tour UI that is still mounting with the registry page.
				startTimer = window.setTimeout(() => {
					startNextStep(NOTARIAL_BOOK_TOUR)
				}, 0)
				return
			}

			if (attempts >= 10) {
				window.clearInterval(interval)
			}
		}, 350)

		return () => {
			window.clearInterval(interval)
			if (startTimer !== undefined) window.clearTimeout(startTimer)
		}
	}, [pathname, startNextStep])

	return null
}
