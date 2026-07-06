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

import { useAppointmentAttachmentsQuery } from "./meeting.hooks"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const POLL_MS = 800
const POPUP_MIN_OPEN_MS = 1500
const PLOT_POPUP_BLOCKED_MSG =
	"Could not open plotting. Allow pop-ups for this site, then try Plot Signature Fields again."

export function useMeetingPlotting(meetingId: string) {
	const queryClient = useQueryClient()
	const attachmentsQ = useAppointmentAttachmentsQuery(meetingId)

	const [plotConfirmDocumentId, setPlotConfirmDocumentId] = React.useState<string | null>(null)
	const [isConfirmingPlot, setIsConfirmingPlot] = React.useState(false)
	const [plottingDocumentId, setPlottingDocumentId] = React.useState<string | null>(null)

	const plotPopupDocumentIdRef = React.useRef<string | null>(null)
	const plotMarkTriggeredRef = React.useRef(false)
	const plotListenersCleanupRef = React.useRef<(() => void) | null>(null)
	const plotPollIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)
	const plotPopupWindowRef = React.useRef<Window | null>(null)
	const plotPopupOpenedAtRef = React.useRef(0)
	const plotRequestInFlightRef = React.useRef(false)

	async function fetchPlotLinkWithRetry(documentId: string): Promise<unknown> {
		const maxAttempts = 2
		let lastError: unknown

		for (let attempt = 0; attempt < maxAttempts; attempt++) {
			try {
				return await (orpcClient as any).session.generateMeetingDocumentPlotLink({
					meetingId,
					documentId,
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

	const documents = React.useMemo(() => {
		return (
			(attachmentsQ.data as { fileObjectId: string; documentName?: string | null }[] | undefined) ??
			[]
		).map(att => ({
			fileObjectId: att.fileObjectId,
			documentName: att.documentName?.trim() || null,
		}))
	}, [attachmentsQ.data])

	const plotConfirmDocumentName = React.useMemo(() => {
		if (!plotConfirmDocumentId) return null
		return documents.find(d => d.fileObjectId === plotConfirmDocumentId)?.documentName ?? null
	}, [plotConfirmDocumentId, documents])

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

	const refetchDocumentSigners = React.useCallback(
		async (documentId: string) => {
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSigners.key({
					input: { meetingId, documentId },
				}),
			})
		},
		[meetingId, queryClient]
	)

	const tryOpenPlotConfirmDialog = React.useCallback(
		(documentId: string) => {
			if (plotMarkTriggeredRef.current) return
			if (plotPopupDocumentIdRef.current !== documentId) return

			const elapsed = Date.now() - plotPopupOpenedAtRef.current
			if (elapsed < POPUP_MIN_OPEN_MS) return

			const win = plotPopupWindowRef.current
			if (win && !win.closed) return

			plotMarkTriggeredRef.current = true
			clearPlotWatchers()
			setPlotConfirmDocumentId(documentId)
			plotPopupDocumentIdRef.current = null
		},
		[clearPlotWatchers]
	)

	const openDoconchainPlotting = React.useCallback(
		async (documentId: string, pendingTab: Window) => {
			if (plotRequestInFlightRef.current) {
				closeDoconchainTab(pendingTab)
				return
			}

			clearPlotWatchers()
			plotMarkTriggeredRef.current = false
			plotRequestInFlightRef.current = true
			setPlottingDocumentId(documentId)

			try {
				const data = (await fetchPlotLinkWithRetry(documentId)) as unknown

				const link =
					extractPlotLink(data) ??
					(typeof data === "object" &&
					data &&
					typeof (data as { plotLink?: string }).plotLink === "string"
						? (data as { plotLink: string }).plotLink
						: extractDoconchainLink(data))

				if (!link) {
					closeDoconchainTab(pendingTab)
					toast.error("Could not load the DocOnChain plotter link.")
					return
				}

				navigateDoconchainTab(pendingTab, ensureDoconchainPlotLinkForOpen(link))

				plotPopupWindowRef.current = pendingTab
				plotPopupDocumentIdRef.current = documentId
				plotPopupOpenedAtRef.current = Date.now()

				await queryClient.invalidateQueries({
					queryKey: api.appointment.listAttachments.key({ input: { id: meetingId } }),
				})

				const onPlotTabMaybeClosed = () => tryOpenPlotConfirmDialog(documentId)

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
				const message = getOrpcMutationErrorMessage(e, "Could not open DocOnChain plotting.")
				toast.error(message)
			} finally {
				plotRequestInFlightRef.current = false
				setPlottingDocumentId(null)
			}
		},
		[clearPlotWatchers, meetingId, queryClient, tryOpenPlotConfirmDialog]
	)

	const handlePlotClick = React.useCallback(
		async (documentId: string) => {
			const pendingTab = openDoconchainPendingTab()
			if (!pendingTab) {
				toast.error(PLOT_POPUP_BLOCKED_MSG)
				return
			}

			try {
				await openDoconchainPlotting(documentId, pendingTab)
			} catch (e) {
				closeDoconchainTab(pendingTab)
				toast.error(getOrpcMutationErrorMessage(e, "Could not start signature plotting."))
			}
		},
		[openDoconchainPlotting]
	)

	const handleConfirmPlotDone = React.useCallback(async () => {
		const documentId = plotConfirmDocumentId
		if (!documentId || !meetingId) {
			setPlotConfirmDocumentId(null)
			return
		}

		setIsConfirmingPlot(true)
		try {
			await (orpcClient as any).session.markMeetingDocumentPlotComplete({
				meetingId,
				documentId,
			})
			await refetchDocumentSigners(documentId)
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: meetingId } }),
			})
			toast.success("Signature fields saved. Signers can now sign in order.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not confirm plotting."))
			plotMarkTriggeredRef.current = false
		} finally {
			setIsConfirmingPlot(false)
			setPlotConfirmDocumentId(null)
		}
	}, [meetingId, plotConfirmDocumentId, refetchDocumentSigners])

	const isPlottingPending = Boolean(plottingDocumentId)

	return {
		plotConfirmDocumentId,
		setPlotConfirmDocumentId,
		plotConfirmDocumentName,
		isConfirmingPlot,
		plottingDocumentId,
		isPlottingPending,
		handlePlotClick,
		handleConfirmPlotDone,
	}
}
