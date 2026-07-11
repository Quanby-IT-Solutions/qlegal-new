"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { useNextStep } from "nextstepjs"

import { setEnpDemoActive } from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { hasCompletedTour } from "@/features/guided-tours/lib/tour-completion"
import { IEN_LIVE_ENP_TOUR } from "@/features/guided-tours/lib/tour-ids"

export function IenLiveEnpTourLauncher() {
	const pathname = usePathname()
	const { startNextStep } = useNextStep()
	const startedRef = React.useRef(false)

	React.useEffect(() => {
		if (pathname !== "/appointments") return
		if (hasCompletedTour(IEN_LIVE_ENP_TOUR)) return
		if (startedRef.current) return

		startedRef.current = true
		const timer = window.setTimeout(() => {
			setEnpDemoActive(true)
			startNextStep(IEN_LIVE_ENP_TOUR)
		}, 700)

		return () => window.clearTimeout(timer)
	}, [pathname, startNextStep])

	return null
}
