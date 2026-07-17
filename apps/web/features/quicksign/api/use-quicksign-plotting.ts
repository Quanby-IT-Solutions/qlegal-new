"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc, orpcClient } from "@/services/orpc/client"
import { ensureDoconchainPlotLinkForOpen } from "@/features/appointments/lib/ensure-doconchain-plot-link"
import {
	extractDoconchainLink,
	extractPlotLink,
} from "@/features/appointments/lib/extract-doconchain-link"
import {
	closeDoconchainTab,
	navigateDoconchainTab,
	openDoconchainPendingTab,
} from "@/features/appointments/lib/open-doconchain-plot-window"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const POLL_MS = 800
const POPUP_MIN_OPEN_MS = 1500
const PLOT_POPUP_BLOCKED_MSG =
	"Could not open plotting. Allow pop-ups for this site, then try Plot Signature Fields again."

export function useQuicksignPlotting(projectId: string | null) {
	const queryClient = useQueryClient()
	const [plotConfirmOpen, setPlotConfirmOpen] = React.useState(false)
	const [isConfirmingPlot, setIsConfirmingPlot] = React.useState(false)
	const [isPlottingPending, setIsPlottingPending] = React.useState(false)

	const plotMarkTriggeredRef = React.useRef(false)
	const plotListenersCleanupRef = React.useRef<(() => void) | null>(null)
	const plotPollIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)
	const plotPopupWindowRef = React.useRef<Window | null>(null)
	const plotPopupOpenedAtRef = React.useRef(0)
	const plotRequestInFlightRef = React.useRef(false)

	async function fetchPlotLinkWithRetry(): Promise<unknown> {
		const maxAttempts = 2
		let lastError: unknown

		for (let attempt = 0; attempt < maxAttempts; attempt++) {
			try {
				return await (orpcClient as any).quicksign.generatePlotLink({
					id: projectId,
				})
			} catch (e) {
				lastError = e
				const msg = getOrpcMutationErrorMessage(e, "")
				const retryable =
					attempt < maxAttempts - 1 &&
					/DocOnChain|plot|signing project|API workspace|API-integrated/i.test(msg)
				if (!retryable) throw e
				await new Promise(resolve => setTimeout(resolve, 1200))
			}
		}

		throw lastError
	}

	const clearPlotWatchers = React.useCallback(() => {
		if (plotPollIntervalRef.current) {
			clearInterval(plotPollIntervalRef.current)
			plotPollIntervalRef.current = null
		}
		plotListenersCleanupRef.current?.()
		plotListenersCleanupRef.current = null
		plotPopupWindowRef.current = null
	}, [])

	React.useEffect(() => {
		return () => clearPlotWatchers()
	}, [clearPlotWatchers])

	const tryOpenPlotConfirmDialog = React.useCallback(() => {
		if (plotMarkTriggeredRef.current) return

		const elapsed = Date.now() - plotPopupOpenedAtRef.current
		if (elapsed < POPUP_MIN_OPEN_MS) return

		const win = plotPopupWindowRef.current
		if (win && !win.closed) return

		plotMarkTriggeredRef.current = true
		clearPlotWatchers()
		setPlotConfirmOpen(true)
	}, [clearPlotWatchers])

	const openDoconchainPlotting = React.useCallback(
		async (pendingTab: Window) => {
			if (!projectId || plotRequestInFlightRef.current) {
				closeDoconchainTab(pendingTab)
				return
			}

			clearPlotWatchers()
			plotMarkTriggeredRef.current = false
			plotRequestInFlightRef.current = true
			setIsPlottingPending(true)

			try {
				const data = (await fetchPlotLinkWithRetry()) as unknown

				const link =
					extractPlotLink(data) ??
					(typeof data === "object" &&
					data &&
					typeof (data as { plotLink?: string }).plotLink === "string"
						? (data as { plotLink: string }).plotLink
						: extractDoconchainLink(data))

				if (!link) {
					closeDoconchainTab(pendingTab)
					toast.error("Could not load the signature plotter link.")
					return
				}

				navigateDoconchainTab(pendingTab, ensureDoconchainPlotLinkForOpen(link))

				plotPopupWindowRef.current = pendingTab
				plotPopupOpenedAtRef.current = Date.now()

				const onPlotTabMaybeClosed = () => tryOpenPlotConfirmDialog()

				plotPollIntervalRef.current = setInterval(onPlotTabMaybeClosed, POLL_MS)

				const onFocus = () => onPlotTabMaybeClosed()
				const onVisibility = () => {
					if (document.visibilityState === "visible") onPlotTabMaybeClosed()
				}
				window.addEventListener("focus", onFocus)
				document.addEventListener("visibilitychange", onVisibility)
				plotListenersCleanupRef.current = () => {
					window.removeEventListener("focus", onFocus)
					document.removeEventListener("visibilitychange", onVisibility)
				}
			} catch (e) {
				closeDoconchainTab(pendingTab)
				toast.error(getOrpcMutationErrorMessage(e, "Could not open signature plotting."))
			} finally {
				plotRequestInFlightRef.current = false
				setIsPlottingPending(false)
			}
		},
		[clearPlotWatchers, projectId, tryOpenPlotConfirmDialog]
	)

	const handlePlotClick = React.useCallback(
		async (existingTab?: Window) => {
			const pendingTab = existingTab ?? openDoconchainPendingTab()
			if (!pendingTab) {
				toast.error(PLOT_POPUP_BLOCKED_MSG)
				return
			}
			await openDoconchainPlotting(pendingTab)
		},
		[openDoconchainPlotting]
	)

	const handleConfirmPlotDone = React.useCallback(async (): Promise<boolean> => {
		if (!projectId) return false

		setIsConfirmingPlot(true)
		try {
			await (orpcClient as any).quicksign.markPlotComplete({ id: projectId })
			await queryClient.invalidateQueries({
				queryKey: api.quicksign.get.key({ input: { id: projectId } }),
			})
			await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
			setPlotConfirmOpen(false)
			toast.success("Signature fields saved. You can now send signing links.")
			return true
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not confirm plotting."))
			plotMarkTriggeredRef.current = false
			return false
		} finally {
			setIsConfirmingPlot(false)
		}
	}, [projectId, queryClient])

	return {
		plotConfirmOpen,
		setPlotConfirmOpen,
		isConfirmingPlot,
		isPlottingPending,
		handlePlotClick,
		handleConfirmPlotDone,
	}
}
