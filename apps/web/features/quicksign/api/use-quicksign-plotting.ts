"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc, orpcClient } from "@/services/orpc/client"
import { isDocusignEmbeddedReturnPath } from "@/features/appointments/lib/docusign-return-path"
import {
	extractDoconchainLink,
	extractPlotLink,
} from "@/features/appointments/lib/extract-doconchain-link"
import {
	applyGuardedPlotLinkToPendingTab,
	closeOpenPlotterWindow,
	isPlotterWindowOpen,
	PLOT_OPEN_ERROR_TOAST,
	PLOT_REOPEN_LOADING_TOAST,
	PLOT_REOPEN_SUCCESS_TOAST,
} from "@/features/appointments/lib/guard-doconchain-plot-open"
import {
	closeDoconchainTab,
	openDoconchainPendingTab,
} from "@/features/appointments/lib/open-doconchain-plot-window"
import {
	DOCUSIGN_EMBEDDED_RETURN_MESSAGE,
	type DocusignEmbeddedReturnMessage,
} from "@/features/quicksign/components/docusign-embedded-return-client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const POLL_MS = 800
const POPUP_MIN_OPEN_MS = 1500
/** User returned to QLegal while the DocOnChain tab is still open (e.g. Send & Sign Later). */
const POPUP_FOCUS_RETURN_MIN_MS = 5_000
const PLOT_POPUP_BLOCKED_MSG =
	"Could not open plotting. Allow pop-ups for this site, then try Plot Signature Fields again."

function popupReturnedFromDocusign(win: Window): boolean {
	try {
		const href = win.location.href
		return (
			isDocusignEmbeddedReturnPath(href) ||
			// Legacy default return before dedicated return page existed.
			(href.includes("/appointments") && !href.includes("/appointments/"))
		)
	} catch {
		// Still on DocuSign (cross-origin) — cannot read location.
		return false
	}
}

export function useQuicksignPlotting(projectId: string | null) {
	const queryClient = useQueryClient()
	const [plotConfirmOpen, setPlotConfirmOpen] = React.useState(false)
	const [isConfirmingPlot, setIsConfirmingPlot] = React.useState(false)
	const [isPlottingPending, setIsPlottingPending] = React.useState(false)
	const [hasOpenPlotterWindow, setHasOpenPlotterWindow] = React.useState(false)
	const [isReloadingPlotter, setIsReloadingPlotter] = React.useState(false)

	const plotMarkTriggeredRef = React.useRef(false)
	const plotListenersCleanupRef = React.useRef<(() => void) | null>(null)
	const plotPollIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)
	const plotPopupWindowRef = React.useRef<Window | null>(null)
	const openPlotterWindowRef = React.useRef<Window | null>(null)
	const openPlotterPollRef = React.useRef<ReturnType<typeof setInterval> | null>(null)
	const plotPopupOpenedAtRef = React.useRef(0)
	const plotRequestInFlightRef = React.useRef(false)
	const autoConfirmInFlightRef = React.useRef(false)

	const stopOpenPlotterWatch = React.useCallback(() => {
		if (openPlotterPollRef.current) {
			clearInterval(openPlotterPollRef.current)
			openPlotterPollRef.current = null
		}
	}, [])

	const startOpenPlotterWatch = React.useCallback(
		(win: Window) => {
			stopOpenPlotterWatch()
			openPlotterWindowRef.current = win
			setHasOpenPlotterWindow(true)
			openPlotterPollRef.current = setInterval(() => {
				if (!isPlotterWindowOpen(openPlotterWindowRef.current)) {
					openPlotterWindowRef.current = null
					setHasOpenPlotterWindow(false)
					if (openPlotterPollRef.current) {
						clearInterval(openPlotterPollRef.current)
						openPlotterPollRef.current = null
					}
				}
			}, POLL_MS)
		},
		[stopOpenPlotterWatch]
	)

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
					/DocOnChain|DocuSign|plot|signing project|API workspace|API-integrated/i.test(msg)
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
		return () => {
			clearPlotWatchers()
			stopOpenPlotterWatch()
			openPlotterWindowRef.current = null
		}
	}, [clearPlotWatchers, stopOpenPlotterWatch])

	const handleConfirmPlotDone = React.useCallback(async (): Promise<boolean> => {
		if (!projectId) return false

		setIsConfirmingPlot(true)
		try {
			const result = (await (orpcClient as any).quicksign.markPlotComplete({ id: projectId })) as {
				plotCompletedAt: string
			}
			queryClient.setQueryData(
				api.quicksign.get.queryKey({ input: { id: projectId } }),
				(prev: { plotCompletedAt?: string | null } | undefined) =>
					prev ? { ...prev, plotCompletedAt: prev.plotCompletedAt ?? result.plotCompletedAt } : prev
			)
			void queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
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

	const finishPlotAfterDocuSignReturn = React.useCallback(async () => {
		if (plotMarkTriggeredRef.current || autoConfirmInFlightRef.current) return
		plotMarkTriggeredRef.current = true
		autoConfirmInFlightRef.current = true
		clearPlotWatchers()
		try {
			const ok = await handleConfirmPlotDone()
			if (!ok) {
				setPlotConfirmOpen(true)
			}
		} finally {
			autoConfirmInFlightRef.current = false
		}
	}, [clearPlotWatchers, handleConfirmPlotDone])

	const tryOpenPlotConfirmDialog = React.useCallback(
		(opts?: { allowOpenTab?: boolean }) => {
			if (plotMarkTriggeredRef.current) return

			const elapsed = Date.now() - plotPopupOpenedAtRef.current
			if (elapsed < POPUP_MIN_OPEN_MS) return

			const win = plotPopupWindowRef.current
			if (win && !win.closed && popupReturnedFromDocusign(win)) {
				closeDoconchainTab(win)
				void finishPlotAfterDocuSignReturn()
				return
			}

			// Prelive DocOnChain often leaves the plot tab open after "Send & Sign Later".
			// Polls only fire when the tab closes; focus/visibility may open confirm while it stays open.
			if (win && !win.closed) {
				if (!opts?.allowOpenTab) return
				if (elapsed < POPUP_FOCUS_RETURN_MIN_MS) return
			}

			plotMarkTriggeredRef.current = true
			clearPlotWatchers()
			setPlotConfirmOpen(true)
		},
		[clearPlotWatchers, finishPlotAfterDocuSignReturn]
	)

	React.useEffect(() => {
		const onMessage = (event: MessageEvent) => {
			if (event.origin !== window.location.origin) return
			const data = event.data as DocusignEmbeddedReturnMessage | null
			if (!data || data.type !== DOCUSIGN_EMBEDDED_RETURN_MESSAGE) return
			if (data.kind !== "plot") return
			if (projectId && data.projectId && data.projectId !== projectId) return
			void finishPlotAfterDocuSignReturn()
		}
		window.addEventListener("message", onMessage)
		return () => window.removeEventListener("message", onMessage)
	}, [finishPlotAfterDocuSignReturn, projectId])

	const openDoconchainPlotting = React.useCallback(
		async (pendingTab: Window, opts?: { suppressOpenToasts?: boolean }): Promise<boolean> => {
			if (!projectId || plotRequestInFlightRef.current) {
				closeDoconchainTab(pendingTab)
				return false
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
					if (!opts?.suppressOpenToasts) {
						toast.error("Could not load the signature plotter link.")
					}
					return false
				}

				const guarded = applyGuardedPlotLinkToPendingTab(pendingTab, link)
				if (!guarded.ok) {
					if (!opts?.suppressOpenToasts) {
						toast.error(PLOT_OPEN_ERROR_TOAST)
					}
					return false
				}

				plotPopupWindowRef.current = pendingTab
				plotPopupOpenedAtRef.current = Date.now()
				startOpenPlotterWatch(pendingTab)

				const onPlotTabMaybeClosed = () => tryOpenPlotConfirmDialog()

				plotPollIntervalRef.current = setInterval(onPlotTabMaybeClosed, POLL_MS)

				const onFocus = () => tryOpenPlotConfirmDialog({ allowOpenTab: true })
				const onVisibility = () => {
					if (document.visibilityState === "visible") {
						tryOpenPlotConfirmDialog({ allowOpenTab: true })
					}
				}
				window.addEventListener("focus", onFocus)
				document.addEventListener("visibilitychange", onVisibility)
				plotListenersCleanupRef.current = () => {
					window.removeEventListener("focus", onFocus)
					document.removeEventListener("visibilitychange", onVisibility)
				}
				return true
			} catch (e) {
				closeDoconchainTab(pendingTab)
				if (!opts?.suppressOpenToasts) {
					toast.error(getOrpcMutationErrorMessage(e, "Could not open signature plotting."))
				}
				return false
			} finally {
				plotRequestInFlightRef.current = false
				setIsPlottingPending(false)
			}
		},
		[clearPlotWatchers, projectId, startOpenPlotterWatch, tryOpenPlotConfirmDialog]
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

	const handleReloadPlotter = React.useCallback(async () => {
		const toastId = toast.loading(PLOT_REOPEN_LOADING_TOAST)
		setIsReloadingPlotter(true)
		closeOpenPlotterWindow(openPlotterWindowRef.current)
		openPlotterWindowRef.current = null
		setHasOpenPlotterWindow(false)
		stopOpenPlotterWatch()

		const pendingTab = openDoconchainPendingTab()
		if (!pendingTab) {
			toast.error(PLOT_OPEN_ERROR_TOAST, { id: toastId })
			setIsReloadingPlotter(false)
			return
		}

		try {
			const opened = await openDoconchainPlotting(pendingTab, { suppressOpenToasts: true })
			if (opened) {
				toast.success(PLOT_REOPEN_SUCCESS_TOAST, { id: toastId })
			} else {
				toast.error(PLOT_OPEN_ERROR_TOAST, { id: toastId })
			}
		} catch {
			closeDoconchainTab(pendingTab)
			toast.error(PLOT_OPEN_ERROR_TOAST, { id: toastId })
		} finally {
			setIsReloadingPlotter(false)
		}
	}, [openDoconchainPlotting, stopOpenPlotterWatch])

	return {
		plotConfirmOpen,
		setPlotConfirmOpen,
		isConfirmingPlot,
		isPlottingPending,
		hasOpenPlotterWindow,
		isReloadingPlotter,
		handlePlotClick,
		handleReloadPlotter,
		handleConfirmPlotDone,
	}
}
