"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc, orpcClient } from "@/services/orpc/client"
import { isDocusignEmbeddedReturnPath } from "@/features/appointments/lib/docusign-return-path"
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

function quicksignPlotPendingStorageKey(projectId: string) {
	return `qlegal:quicksign-plot-pending:${projectId}`
}

function clearQuicksignPlotPending(projectId: string) {
	if (typeof sessionStorage === "undefined") return
	sessionStorage.removeItem(quicksignPlotPendingStorageKey(projectId))
}

function isPlotAlreadySentHealMessage(message: string): boolean {
	return /signature fields were already sent|project has already been sent/i.test(message)
}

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
	const [plotConfirmOpen, setPlotConfirmOpenState] = React.useState(false)
	const setPlotConfirmOpen = React.useCallback(
		(open: boolean) => {
			setPlotConfirmOpenState(open)
			if (!open && projectId) {
				plotMarkTriggeredRef.current = false
				clearQuicksignPlotPending(projectId)
			}
		},
		[projectId]
	)
	const [isConfirmingPlot, setIsConfirmingPlot] = React.useState(false)
	const [isPlottingPending, setIsPlottingPending] = React.useState(false)

	const plotMarkTriggeredRef = React.useRef(false)
	const plotListenersCleanupRef = React.useRef<(() => void) | null>(null)
	const plotPollIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)
	const plotPopupWindowRef = React.useRef<Window | null>(null)
	const plotPopupOpenedAtRef = React.useRef(0)
	const plotRequestInFlightRef = React.useRef(false)
	const autoConfirmInFlightRef = React.useRef(false)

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
				// Backend already persisted plotCompletedAt for this case — do not retry minting.
				if (isPlotAlreadySentHealMessage(msg)) throw e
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
		return () => clearPlotWatchers()
	}, [clearPlotWatchers])

	const invalidateAfterPlotComplete = React.useCallback(async () => {
		if (!projectId) return
		await queryClient.invalidateQueries({
			queryKey: api.quicksign.get.key({ input: { id: projectId } }),
		})
		await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
	}, [projectId, queryClient])

	const handleConfirmPlotDone = React.useCallback(
		async (opts?: { silent?: boolean }): Promise<boolean> => {
			if (!projectId) return false

			setIsConfirmingPlot(true)
			try {
				await (orpcClient as any).quicksign.markPlotComplete({ id: projectId })
				if (projectId) clearQuicksignPlotPending(projectId)
				await invalidateAfterPlotComplete()
				setPlotConfirmOpenState(false)
				if (!opts?.silent) {
					toast.success("Signature fields saved. You can now send signing links.")
				}
				return true
			} catch (e) {
				if (!opts?.silent) {
					toast.error(getOrpcMutationErrorMessage(e, "Could not confirm plotting."))
				}
				plotMarkTriggeredRef.current = false
				return false
			} finally {
				setIsConfirmingPlot(false)
			}
		},
		[invalidateAfterPlotComplete, projectId]
	)

	const finishPlotAfterDocuSignReturn = React.useCallback(async () => {
		if (plotMarkTriggeredRef.current || autoConfirmInFlightRef.current) return
		plotMarkTriggeredRef.current = true
		autoConfirmInFlightRef.current = true
		clearPlotWatchers()
		try {
			const ok = await handleConfirmPlotDone()
			if (!ok) {
				setPlotConfirmOpenState(true)
			}
		} finally {
			autoConfirmInFlightRef.current = false
		}
	}, [clearPlotWatchers, handleConfirmPlotDone])

	const tryOpenPlotConfirmDialog = React.useCallback(
		(opts?: { allowOpenTab?: boolean }) => {
			if (plotMarkTriggeredRef.current || autoConfirmInFlightRef.current) return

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
				plotMarkTriggeredRef.current = true
				clearPlotWatchers()
				setPlotConfirmOpenState(true)
				return
			}

			// Tab closed: try auto-confirm first (covers pre-signed "Confirm and Sign Now").
			// Fall back to the Yes/No dialog when DocOnChain is still draft / not ready.
			plotMarkTriggeredRef.current = true
			clearPlotWatchers()
			autoConfirmInFlightRef.current = true
			void (async () => {
				try {
					const ok = await handleConfirmPlotDone({ silent: true })
					if (ok) {
						toast.success("Signature fields saved. You can now send signing links.")
						return
					}
					setPlotConfirmOpenState(true)
				} finally {
					autoConfirmInFlightRef.current = false
				}
			})()
		},
		[clearPlotWatchers, finishPlotAfterDocuSignReturn, handleConfirmPlotDone]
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

	React.useEffect(() => {
		if (!projectId) return

		const checkPendingConfirm = () => {
			if (plotConfirmOpen || plotMarkTriggeredRef.current || autoConfirmInFlightRef.current) {
				return
			}
			const pendingKey = quicksignPlotPendingStorageKey(projectId)
			if (!sessionStorage.getItem(pendingKey)) return

			const win = plotPopupWindowRef.current
			if (win && !win.closed) return

			void tryOpenPlotConfirmDialog()
		}

		checkPendingConfirm()
		const onFocus = () => checkPendingConfirm()
		const onVisibility = () => {
			if (document.visibilityState === "visible") checkPendingConfirm()
		}
		window.addEventListener("focus", onFocus)
		document.addEventListener("visibilitychange", onVisibility)
		return () => {
			window.removeEventListener("focus", onFocus)
			document.removeEventListener("visibilitychange", onVisibility)
		}
	}, [plotConfirmOpen, projectId, tryOpenPlotConfirmDialog])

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
				sessionStorage.setItem(quicksignPlotPendingStorageKey(projectId), String(Date.now()))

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
			} catch (e) {
				closeDoconchainTab(pendingTab)
				const msg = getOrpcMutationErrorMessage(e, "Could not open signature plotting.")
				if (isPlotAlreadySentHealMessage(msg)) {
					clearQuicksignPlotPending(projectId)
					await invalidateAfterPlotComplete()
					toast.success(
						"Signature fields were already sent in DocOnChain. Continuing with signing."
					)
					return
				}
				toast.error(msg)
			} finally {
				plotRequestInFlightRef.current = false
				setIsPlottingPending(false)
			}
		},
		[clearPlotWatchers, invalidateAfterPlotComplete, projectId, tryOpenPlotConfirmDialog]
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

	return {
		plotConfirmOpen,
		setPlotConfirmOpen,
		isConfirmingPlot,
		isPlottingPending,
		handlePlotClick,
		handleConfirmPlotDone: () => handleConfirmPlotDone(),
	}
}
