"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { useNextStep } from "nextstepjs"

import { hasCompletedTour } from "@/features/guided-tours/lib/tour-completion"
import { BOOK_NOTARIZATION_TOUR } from "@/features/guided-tours/lib/tour-ids"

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
			startNextStep(BOOK_NOTARIZATION_TOUR)
		}, 700)

		return () => window.clearTimeout(timer)
	}, [pathname, startNextStep])

	return null
}
