"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { useNextStep } from "nextstepjs"

import {
	isTermsAcceptanceOpen,
	useTermsAcceptanceOpen,
} from "@/features/auth/lib/terms-acceptance-bridge"
import {
	isEnpCommissionNoticeOpen,
	subscribeEnpCommissionNotice,
} from "@/features/dashboard/lib/enp-commission-notice-bridge"
import {
	hasCompletedTour,
	markTourCompleted,
	resetTourCompletion,
} from "@/features/guided-tours/lib/tour-completion"
import { ENP_DASHBOARD_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"

/**
 * Auto-starts the ENP dashboard sidebar tour the first time an ENP lands on
 * `/dashboard`. It only fires once the first sidebar anchor is actually present
 * and visible in the DOM, so it stays dormant on the mobile off-canvas sidebar or
 * the top-nav layout where those anchors don't exist.
 *
 * Also waits until the commission blocked/expiring dialog and first-login legal
 * documents modal are closed so the tour spotlight is not competing with them.
 */
export function EnpDashboardTourLauncher() {
	const pathname = usePathname()
	const { startNextStep, closeNextStep, currentTour, isNextStepVisible } = useNextStep()
	const startedRef = React.useRef(false)
	const [noticeOpen, setNoticeOpen] = React.useState(() => isEnpCommissionNoticeOpen())
	const termsOpen = useTermsAcceptanceOpen()
	const blocked = noticeOpen || termsOpen

	React.useEffect(() => {
		setNoticeOpen(isEnpCommissionNoticeOpen())
		return subscribeEnpCommissionNotice(() => {
			setNoticeOpen(isEnpCommissionNoticeOpen())
		})
	}, [])

	// If a blocking modal opens while this tour is visible, close the tour and
	// allow it to auto-start again after the modal is dismissed.
	React.useEffect(() => {
		if (termsOpen) {
			startedRef.current = false
			resetTourCompletion(ENP_DASHBOARD_TOUR)
			if (currentTour === ENP_DASHBOARD_TOUR && isNextStepVisible) {
				closeNextStep()
			}
			return
		}

		if (!noticeOpen) return
		if (currentTour !== ENP_DASHBOARD_TOUR || !isNextStepVisible) return

		closeNextStep()
		startedRef.current = false
		resetTourCompletion(ENP_DASHBOARD_TOUR)
	}, [termsOpen, noticeOpen, closeNextStep, currentTour, isNextStepVisible])

	React.useEffect(() => {
		if (pathname !== "/dashboard") return
		if (hasCompletedTour(ENP_DASHBOARD_TOUR)) return
		if (startedRef.current) return
		if (blocked) return

		let attempts = 0
		const interval = window.setInterval(() => {
			attempts += 1

			if (isEnpCommissionNoticeOpen() || isTermsAcceptanceOpen()) {
				return
			}

			const anchor = document.getElementById(tourAnchors.enpSidebarDashboard)
			const isVisible = anchor !== null && anchor.getClientRects().length > 0

			if (isVisible) {
				window.clearInterval(interval)
				startedRef.current = true
				// Mark as seen the moment it auto-starts so it never re-launches on a
				// later login, even if the user dismisses it without pressing Skip/Done
				// (navigating away, refreshing, pressing Escape, etc.). The header
				// "Portal guide" button still replays it on demand (it resets the flag).
				markTourCompleted(ENP_DASHBOARD_TOUR)
				startNextStep(ENP_DASHBOARD_TOUR)
				return
			}

			// Give the sidebar a moment to mount; bail out if it never appears
			// (e.g. mobile off-canvas sidebar or top-nav layout).
			if (attempts >= 6) {
				window.clearInterval(interval)
			}
		}, 350)

		return () => window.clearInterval(interval)
	}, [pathname, startNextStep, blocked])

	return null
}
