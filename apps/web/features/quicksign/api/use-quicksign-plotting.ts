"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc, orpcClient } from "@/services/orpc/client"
import { isDocusignEmbeddedReturnPath } from "@/features/appointments/lib/docusign-return-path"
import {
	ensureDoconchainPlotLinkForOpen,
	extractMintedDoconchainProjectUuid,
	openedDoconchainPlotLinkMatchesProject,
} from "@/features/appointments/lib/ensure-doconchain-plot-link"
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

function popupReturnedToQlegal(win: Window): boolean {
	try {
		const href = win.location.href
		return (
			isDocusignEmbeddedReturnPath(href) ||
			href.includes("/quicksign/adobe-sign-return") ||
			// Legacy default return before dedicated return page existed.
			(href.includes("/appointments") && !href.includes("/appointments/"))
		)
	} catch {
		// Still on the vendor's hosted page (cross-origin) — cannot read location.
		return false
	}
}

export function useQuicksignPlotting(projectId: string | null) {
	const queryClient = useQueryClient()
	const [plotConfirmOpen, setPlotConfirmOpen] = React.useState(false)
	const [isConfirmingPlot, setIsConfirmingPlot] = React.useState(false)
	const [isPlottingPending, setIsPlottingPending] = React.useState(false)
	const [plotConfirmProvider, setPlotConfirmProvider] = React.useState<
		"doconchain" | "docusign" | "adobe_sign" | null
	>(null)
	const plotProviderRef = React.useRef<"doconchain" | "docusign" | "adobe_sign" | null>(null)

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
			setPlotConfirmProvider(null)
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

	/** Adobe-only "No" — closes without sending. Re-plotting resets the popup-close flag itself. */
	const handleCancelPlot = React.useCallback(() => {
		setPlotConfirmOpen(false)
		setPlotConfirmProvider(null)
	}, [])

	const finishPlotAfterDocuSignReturn = React.useCallback(async () => {
		if (plotMarkTriggeredRef.current || autoConfirmInFlightRef.current) return
		plotMarkTriggeredRef.current = true
		autoConfirmInFlightRef.current = true
		clearPlotWatchers()
		try {
			const ok = await handleConfirmPlotDone()
			if (!ok) {
				setPlotConfirmProvider(plotProviderRef.current)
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
			if (win && !win.closed && popupReturnedToQlegal(win)) {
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
			setPlotConfirmProvider(plotProviderRef.current)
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

				plotProviderRef.current = (
					typeof data === "object" && data
						? (data as { provider?: "doconchain" | "docusign" | "adobe_sign" }).provider
						: undefined
				) as "doconchain" | "docusign" | "adobe_sign" | null

				const readyLink = ensureDoconchainPlotLinkForOpen(link)
				const mintedUuid = extractMintedDoconchainProjectUuid(data)
				// FIX-120523: do not arm plot-complete confirm for a tab that opened a
				// different DocOnChain project than the one just minted.
				if (!openedDoconchainPlotLinkMatchesProject(readyLink, mintedUuid)) {
					closeDoconchainTab(pendingTab)
					toast.error(
						"The plotter opened a different signing project. Refresh the page and try Plot Signature Fields again."
					)
					return
				}

				navigateDoconchainTab(pendingTab, readyLink)

				plotPopupWindowRef.current = pendingTab
				plotPopupOpenedAtRef.current = Date.now()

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

	return {
		plotConfirmOpen,
		setPlotConfirmOpen,
		isConfirmingPlot,
		isPlottingPending,
		plotConfirmProvider,
		handlePlotClick,
		handleConfirmPlotDone,
		handleCancelPlot,
	}
}
