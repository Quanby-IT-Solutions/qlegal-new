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

import { useAppointmentAttachmentsQuery } from "./meeting.hooks"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const POLL_MS = 800
const POPUP_MIN_OPEN_MS = 1500
/** User returned to QLegal while the DocOnChain tab is still open (e.g. Send & Sign Later). */
const POPUP_FOCUS_RETURN_MIN_MS = 5_000
const PLOT_POPUP_BLOCKED_MSG =
	"Could not open plotting. Allow pop-ups for this site, then try Plot Signature Fields again."
const ALREADY_SENT_MARKED_READY_RE = /already sent in DocOnChain.*marked ready for signing/i
const ALREADY_SENT_TOAST = "This document was already sent in Blockchain. Signers can now sign."

function popupReturnedFromDocusign(win: Window): boolean {
	try {
		const href = win.location.href
		return (
			isDocusignEmbeddedReturnPath(href) ||
			(href.includes("/appointments") && !href.includes("/appointments/"))
		)
	} catch {
		return false
	}
}

export function useMeetingPlotting(meetingId: string) {
	const queryClient = useQueryClient()
	const attachmentsQ = useAppointmentAttachmentsQuery(meetingId)

	const [plotConfirmDocumentId, setPlotConfirmDocumentId] = React.useState<string | null>(null)
	const [isConfirmingPlot, setIsConfirmingPlot] = React.useState(false)
	const [plottingDocumentId, setPlottingDocumentId] = React.useState<string | null>(null)
	const [openPlotterDocumentId, setOpenPlotterDocumentId] = React.useState<string | null>(null)
	const [isReloadingPlotter, setIsReloadingPlotter] = React.useState(false)

	const plotPopupDocumentIdRef = React.useRef<string | null>(null)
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
		(win: Window, documentId: string) => {
			stopOpenPlotterWatch()
			openPlotterWindowRef.current = win
			setOpenPlotterDocumentId(documentId)
			openPlotterPollRef.current = setInterval(() => {
				if (!isPlotterWindowOpen(openPlotterWindowRef.current)) {
					openPlotterWindowRef.current = null
					setOpenPlotterDocumentId(null)
					if (openPlotterPollRef.current) {
						clearInterval(openPlotterPollRef.current)
						openPlotterPollRef.current = null
					}
				}
			}, POLL_MS)
		},
		[stopOpenPlotterWatch]
	)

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
					/DocOnChain|DocuSign|plot|signing project|API workspace|API-integrated/i.test(msg)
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
		return () => {
			clearPlotWatchers()
			stopOpenPlotterWatch()
			openPlotterWindowRef.current = null
		}
	}, [clearPlotWatchers, stopOpenPlotterWatch])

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

	const applyPlotCompleted = React.useCallback(
		(documentId: string, plotCompletedAt: string | null) => {
			if (plotCompletedAt) {
				queryClient.setQueryData(
					api.session.listMeetingDocumentSigners.key({
						input: { meetingId, documentId },
					}),
					(current: { plotCompletedAt?: string | null } | undefined) =>
						current ? { ...current, plotCompletedAt } : current
				)
			}
			void refetchDocumentSigners(documentId)
			void queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: meetingId } }),
			})
		},
		[meetingId, queryClient, refetchDocumentSigners]
	)

	const confirmPlotForDocument = React.useCallback(
		async (documentId: string): Promise<boolean> => {
			setIsConfirmingPlot(true)
			try {
				const result = (await (orpcClient as any).session.markMeetingDocumentPlotComplete({
					meetingId,
					documentId,
				})) as { plotCompletedAt?: string | null }
				applyPlotCompleted(documentId, result.plotCompletedAt ?? new Date().toISOString())
				toast.success("Signature fields saved. Signers can now sign in order.")
				return true
			} catch (e) {
				toast.error(getOrpcMutationErrorMessage(e, "Could not confirm plotting."))
				plotMarkTriggeredRef.current = false
				return false
			} finally {
				setIsConfirmingPlot(false)
				setPlotConfirmDocumentId(null)
			}
		},
		[applyPlotCompleted, meetingId]
	)

	const finishPlotAfterDocuSignReturn = React.useCallback(
		async (documentId: string) => {
			if (plotMarkTriggeredRef.current || autoConfirmInFlightRef.current) return
			if (plotPopupDocumentIdRef.current && plotPopupDocumentIdRef.current !== documentId) return
			plotMarkTriggeredRef.current = true
			autoConfirmInFlightRef.current = true
			clearPlotWatchers()
			plotPopupDocumentIdRef.current = null
			try {
				const ok = await confirmPlotForDocument(documentId)
				if (!ok) {
					setPlotConfirmDocumentId(documentId)
				}
			} finally {
				autoConfirmInFlightRef.current = false
			}
		},
		[clearPlotWatchers, confirmPlotForDocument]
	)

	const tryOpenPlotConfirmDialog = React.useCallback(
		(documentId: string, opts?: { allowOpenTab?: boolean }) => {
			if (plotMarkTriggeredRef.current) return
			if (plotPopupDocumentIdRef.current !== documentId) return

			const elapsed = Date.now() - plotPopupOpenedAtRef.current
			if (elapsed < POPUP_MIN_OPEN_MS) return

			const win = plotPopupWindowRef.current
			if (win && !win.closed && popupReturnedFromDocusign(win)) {
				closeDoconchainTab(win)
				void finishPlotAfterDocuSignReturn(documentId)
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
			setPlotConfirmDocumentId(documentId)
			plotPopupDocumentIdRef.current = null
		},
		[clearPlotWatchers, finishPlotAfterDocuSignReturn]
	)

	React.useEffect(() => {
		const onMessage = (event: MessageEvent) => {
			if (event.origin !== window.location.origin) return
			const data = event.data as DocusignEmbeddedReturnMessage | null
			if (!data || data.type !== DOCUSIGN_EMBEDDED_RETURN_MESSAGE) return
			if (data.kind !== "plot") return
			if (data.meetingId && data.meetingId !== meetingId) return
			const documentId = data.documentId ?? plotPopupDocumentIdRef.current
			if (!documentId) return
			void finishPlotAfterDocuSignReturn(documentId)
		}
		window.addEventListener("message", onMessage)
		return () => window.removeEventListener("message", onMessage)
	}, [finishPlotAfterDocuSignReturn, meetingId])

	const openDoconchainPlotting = React.useCallback(
		async (
			documentId: string,
			pendingTab: Window,
			opts?: { suppressOpenToasts?: boolean }
		): Promise<boolean> => {
			if (plotRequestInFlightRef.current) {
				closeDoconchainTab(pendingTab)
				return false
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
				plotPopupDocumentIdRef.current = documentId
				plotPopupOpenedAtRef.current = Date.now()
				startOpenPlotterWatch(pendingTab, documentId)

				await queryClient.invalidateQueries({
					queryKey: api.appointment.listAttachments.key({ input: { id: meetingId } }),
				})

				const onPlotTabMaybeClosed = () => tryOpenPlotConfirmDialog(documentId)

				plotPollIntervalRef.current = setInterval(onPlotTabMaybeClosed, POLL_MS)

				const onFocus = () => tryOpenPlotConfirmDialog(documentId, { allowOpenTab: true })
				const onVisibility = () => {
					if (document.visibilityState === "visible") {
						tryOpenPlotConfirmDialog(documentId, { allowOpenTab: true })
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
				const msg = getOrpcMutationErrorMessage(e, "Could not open signature plotting.")
				if (ALREADY_SENT_MARKED_READY_RE.test(msg)) {
					applyPlotCompleted(documentId, null)
					if (!opts?.suppressOpenToasts) {
						toast.success(ALREADY_SENT_TOAST)
					}
					return true
				}
				if (!opts?.suppressOpenToasts) {
					toast.error(msg)
				}
				return false
			} finally {
				plotRequestInFlightRef.current = false
				setPlottingDocumentId(null)
			}
		},
		[
			applyPlotCompleted,
			clearPlotWatchers,
			meetingId,
			queryClient,
			startOpenPlotterWatch,
			tryOpenPlotConfirmDialog,
		]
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

	const handleReloadPlotter = React.useCallback(
		async (documentId: string) => {
			const toastId = toast.loading(PLOT_REOPEN_LOADING_TOAST)
			setIsReloadingPlotter(true)
			closeOpenPlotterWindow(openPlotterWindowRef.current)
			openPlotterWindowRef.current = null
			setOpenPlotterDocumentId(null)
			stopOpenPlotterWatch()

			const pendingTab = openDoconchainPendingTab()
			if (!pendingTab) {
				toast.error(PLOT_OPEN_ERROR_TOAST, { id: toastId })
				setIsReloadingPlotter(false)
				return
			}

			try {
				const opened = await openDoconchainPlotting(documentId, pendingTab, {
					suppressOpenToasts: true,
				})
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
		},
		[openDoconchainPlotting, stopOpenPlotterWatch]
	)

	const handleConfirmPlotDone = React.useCallback(async () => {
		const documentId = plotConfirmDocumentId
		if (!documentId || !meetingId) {
			setPlotConfirmDocumentId(null)
			return
		}
		await confirmPlotForDocument(documentId)
	}, [confirmPlotForDocument, meetingId, plotConfirmDocumentId])

	const handleDeclinePlotDone = React.useCallback(async () => {
		const documentId = plotConfirmDocumentId
		setPlotConfirmDocumentId(null)
		if (!documentId || !meetingId) return
		try {
			const result = (await (orpcClient as any).session.syncMeetingDocumentPlotStatus({
				meetingId,
				documentId,
			})) as { plotCompletedAt?: string | null }
			if (result.plotCompletedAt) {
				applyPlotCompleted(documentId, result.plotCompletedAt)
				toast.success(ALREADY_SENT_TOAST)
				return
			}
		} catch {
			// Status check is best-effort; the ENP can still re-open Plot Signature Fields.
		}
		toast.info(
			"Plotting not confirmed. Open Plot Signature Fields again when you're ready to send."
		)
	}, [applyPlotCompleted, meetingId, plotConfirmDocumentId])

	const isPlottingPending = Boolean(plottingDocumentId)

	return {
		plotConfirmDocumentId,
		setPlotConfirmDocumentId,
		plotConfirmDocumentName,
		isConfirmingPlot,
		plottingDocumentId,
		isPlottingPending,
		openPlotterDocumentId,
		isReloadingPlotter,
		handlePlotClick,
		handleReloadPlotter,
		handleConfirmPlotDone,
		handleDeclinePlotDone,
	}
}
