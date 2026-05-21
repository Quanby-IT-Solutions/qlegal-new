"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { AppointmentAttachment } from "@repo/contracts"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { extractDoconchainLink } from "@/features/appointments/lib/extract-doconchain-link"
import { openDoconchainTab } from "@/features/appointments/lib/open-doconchain-plot-window"
import { orpc, orpcClient } from "@/services/orpc/client"

import { useAppointmentAttachmentsQuery } from "./meeting.hooks"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const POLL_MS = 800
const POPUP_MIN_OPEN_MS = 1500
const PRE_GENERATED_LINK_MAX_AGE_MS = 2 * 60 * 1000
const STALE_LINK_CHECK_INTERVAL_MS = 60 * 1000

type PreGenKind = "sign" | "plot"

interface PreGenEntry {
	link: string
	projectUuid: string
	createdAt: number
	kind: PreGenKind
}

export function useDocumentSigning(meetingId: string, isEnp: boolean) {
	const queryClient = useQueryClient()
	const attachmentsQ = useAppointmentAttachmentsQuery(meetingId)

	const [plotConfirmDocumentId, setPlotConfirmDocumentId] = React.useState<string | null>(null)
	const [isConfirmingPlot, setIsConfirmingPlot] = React.useState(false)
	const [plottingDocumentId, setPlottingDocumentId] = React.useState<string | null>(null)
	const [signingDocumentId, setSigningDocumentId] = React.useState<string | null>(null)
	const [isPlottingAction, setIsPlottingAction] = React.useState(false)
	const [userConfirmedPlottedDocumentIds, setUserConfirmedPlottedDocumentIds] = React.useState(
		() => new Set<string>()
	)
	const [localSignedDocumentIds, setLocalSignedDocumentIds] = React.useState(() => new Set<string>())

	const plotPopupDocumentIdRef = React.useRef<string | null>(null)
	const plotOpenedAtRef = React.useRef(0)
	const plotConfirmTriggeredRef = React.useRef(false)
	const plotListenersCleanupRef = React.useRef<(() => void) | null>(null)
	const signPopupDocumentIdRef = React.useRef<string | null>(null)
	const signMarkTriggeredRef = React.useRef(false)
	const signListenersCleanupRef = React.useRef<(() => void) | null>(null)
	const plotPollIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)
	const signPollIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)
	const plotPopupWindowRef = React.useRef<Window | null>(null)
	const signPopupWindowRef = React.useRef<Window | null>(null)
	const signPopupOpenedAtRef = React.useRef(0)
	const preGeneratedPlotLinksRef = React.useRef(new Map<string, string>())
	const preGeneratedSignLinksRef = React.useRef(new Map<string, PreGenEntry>())
	const preGenInFlightRef = React.useRef(new Set<string>())

	const documents = React.useMemo(() => {
		return ((attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []).map(att => ({
			fileObjectId: att.fileObjectId,
			documentName: att.documentName?.trim() || null,
			doconchainProjectUuid: att.doconchainProjectUuid?.trim() || null,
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

	const clearSignWatchers = React.useCallback(() => {
		if (signPollIntervalRef.current) {
			clearInterval(signPollIntervalRef.current)
			signPollIntervalRef.current = null
		}
		signListenersCleanupRef.current?.()
		signListenersCleanupRef.current = null
		signPopupWindowRef.current = null
	}, [])

	React.useEffect(() => {
		return () => {
			clearPlotWatchers()
			clearSignWatchers()
		}
	}, [clearPlotWatchers, clearSignWatchers])

	const tryOpenPlotConfirmDialog = React.useCallback((documentId: string) => {
		if (plotConfirmTriggeredRef.current) return
		if (plotPopupDocumentIdRef.current !== documentId) return

		const elapsed = Date.now() - plotOpenedAtRef.current
		if (elapsed < POPUP_MIN_OPEN_MS) return

		const win = plotPopupWindowRef.current
		if (win && !win.closed) return

		plotConfirmTriggeredRef.current = true
		clearPlotWatchers()
		preGeneratedPlotLinksRef.current.delete(documentId)
		setPlotConfirmDocumentId(documentId)
		plotPopupDocumentIdRef.current = null
	}, [clearPlotWatchers])

	React.useEffect(() => {
		const id = setInterval(() => {
			const now = Date.now()
			for (const [key, entry] of preGeneratedSignLinksRef.current.entries()) {
				if (now - entry.createdAt > PRE_GENERATED_LINK_MAX_AGE_MS) {
					preGeneratedSignLinksRef.current.delete(key)
				}
			}
		}, STALE_LINK_CHECK_INTERVAL_MS)
		return () => clearInterval(id)
	}, [])

	const isDocumentPlotted = React.useCallback(
		(documentId: string, serverPlotCompletedAt: string | null | undefined) => {
			return Boolean(serverPlotCompletedAt) || userConfirmedPlottedDocumentIds.has(documentId)
		},
		[userConfirmedPlottedDocumentIds]
	)

	const refetchDocumentSigners = React.useCallback(
		async (documentId: string) => {
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSigners.key({
					input: { meetingId, documentId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: meetingId } }),
			})
		},
		[meetingId, queryClient]
	)

	const tryMarkSignedAfterSignTabClosed = React.useCallback(
		(documentId: string) => {
			if (signMarkTriggeredRef.current) return
			if (signPopupDocumentIdRef.current !== documentId) return

			const elapsed = Date.now() - signPopupOpenedAtRef.current
			if (elapsed < POPUP_MIN_OPEN_MS) return

			const win = signPopupWindowRef.current
			if (win && !win.closed) return

			signMarkTriggeredRef.current = true
			clearSignWatchers()
			preGeneratedSignLinksRef.current.delete(documentId)
			signPopupDocumentIdRef.current = null

			void (async () => {
				try {
					await (orpcClient as any).session.markSignedForCurrentUser({
						meetingId,
						documentId,
					})
					setLocalSignedDocumentIds(prev => {
						const next = new Set(prev)
						next.add(documentId)
						return next
					})
					await refetchDocumentSigners(documentId)
					toast.success("Your signature was recorded. The next signer can proceed.")
				} catch (e) {
					signMarkTriggeredRef.current = false
					const msg = getOrpcMutationErrorMessage(e, "")
					if (!/not found|forbidden/i.test(msg) && msg.length > 0) {
						toast.error(
							getOrpcMutationErrorMessage(e, "Could not update your signature status.")
						)
					}
				}
			})()
		},
		[clearSignWatchers, meetingId, refetchDocumentSigners]
	)

	const onPreGeneratedLink = React.useCallback(
		(
			documentId: string,
			link: string,
			projectUuid: string,
			kind: PreGenKind
		) => {
			if (kind === "plot") {
				preGeneratedPlotLinksRef.current.set(documentId, link)
				return
			}
			preGeneratedSignLinksRef.current.set(documentId, {
				link,
				projectUuid,
				createdAt: Date.now(),
				kind: "sign",
			})
		},
		[]
	)

	const getCachedSignLink = React.useCallback(
		(documentId: string, projectUuid: string): string | null => {
			const entry = preGeneratedSignLinksRef.current.get(documentId)
			if (!entry || entry.kind !== "sign") return null
			if (entry.projectUuid !== projectUuid) {
				preGeneratedSignLinksRef.current.delete(documentId)
				return null
			}
			if (Date.now() - entry.createdAt > PRE_GENERATED_LINK_MAX_AGE_MS) {
				preGeneratedSignLinksRef.current.delete(documentId)
				return null
			}
			return entry.link
		},
		[]
	)

	const handleSignClick = React.useCallback(
		async (
			projectUuid: string,
			email: string,
			documentId: string,
			isPlotting: boolean
		) => {
			if (isPlotting) {
				if (!isEnp) return

				clearPlotWatchers()
				plotConfirmTriggeredRef.current = false
				setIsPlottingAction(true)
				setPlottingDocumentId(documentId)

				try {
					let plotLink = preGeneratedPlotLinksRef.current.get(documentId)
					if (!plotLink) {
						const result = (await (orpcClient as any).session.initiateMeetingSigning({
							meetingId,
							documentId,
							email,
							projectUuid: projectUuid || undefined,
							isPlotting: true,
						})) as { link: string }
						plotLink = extractDoconchainLink(result) ?? result.link
						preGeneratedPlotLinksRef.current.set(documentId, plotLink)
					}

					const plotTab = openDoconchainTab(plotLink)
					if (!plotTab) {
						toast.error(
							"Could not open the plotter. Allow pop-ups for this site, then try Plot Signature again."
						)
						return
					}

					plotPopupWindowRef.current = plotTab
					plotPopupDocumentIdRef.current = documentId
					plotOpenedAtRef.current = Date.now()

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
					toast.error(getOrpcMutationErrorMessage(e, "Could not open the DocOnChain plotter."))
				} finally {
					setPlottingDocumentId(null)
					setIsPlottingAction(false)
				}
				return
			}

			const uuid = projectUuid?.trim()
			const signerEmail = email?.trim()
			if (!uuid || !signerEmail) {
				toast.error("Missing DocOnChain project or signer email.")
				return
			}

			clearSignWatchers()
			signMarkTriggeredRef.current = false
			setSigningDocumentId(documentId)

			try {
				let link = getCachedSignLink(documentId, uuid)

				if (!link) {
					const data = (await (orpcClient as any).session.initiateMeetingSigning({
						meetingId,
						documentId,
						email: signerEmail,
						projectUuid: uuid,
						isPlotting: false,
					})) as unknown

					link = extractDoconchainLink(data)
					if (!link) {
						const fallback = (await (orpcClient as any).session.generateMeetingDocumentSignLink({
							meetingId,
							documentId,
							signerEmail,
						})) as { signLink: string }
						link = fallback.signLink
					}
				}

				preGeneratedSignLinksRef.current.set(documentId, {
					link,
					projectUuid: uuid,
					createdAt: Date.now(),
					kind: "sign",
				})

				const signTab = openDoconchainTab(link)
				if (!signTab) {
					toast.error(
						"Could not open signing. Allow pop-ups for this site, then try Sign Document again."
					)
					return
				}

				signPopupWindowRef.current = signTab
				signPopupDocumentIdRef.current = documentId
				signPopupOpenedAtRef.current = Date.now()

				const onSignTabMaybeClosed = () => tryMarkSignedAfterSignTabClosed(documentId)

				signPollIntervalRef.current = setInterval(onSignTabMaybeClosed, POLL_MS)

				const onFocus = () => onSignTabMaybeClosed()
				const onVisibility = () => {
					if (document.visibilityState === "visible") onSignTabMaybeClosed()
				}
				window.addEventListener("focus", onFocus)
				document.addEventListener("visibilitychange", onVisibility)
				signListenersCleanupRef.current = () => {
					window.removeEventListener("focus", onFocus)
					document.removeEventListener("visibilitychange", onVisibility)
				}
			} catch (e) {
				toast.error(getOrpcMutationErrorMessage(e, "Could not open DocOnChain signing."))
			} finally {
				setSigningDocumentId(null)
				setIsPlottingAction(false)
			}
		},
		[
			clearPlotWatchers,
			clearSignWatchers,
			getCachedSignLink,
			isEnp,
			meetingId,
			tryMarkSignedAfterSignTabClosed,
			tryOpenPlotConfirmDialog,
		]
	)

	const preGenerateSignLink = React.useCallback(
		async (documentId: string, projectUuid: string, email: string) => {
			const key = `sign-${documentId}-${projectUuid}`
			if (preGenInFlightRef.current.has(key)) return
			if (getCachedSignLink(documentId, projectUuid)) return

			preGenInFlightRef.current.add(key)
			try {
				const data = (await (orpcClient as any).session.initiateMeetingSigning({
					meetingId,
					documentId,
					email,
					projectUuid,
					isPlotting: false,
				})) as unknown
				const link = extractDoconchainLink(data)
				if (link) {
					onPreGeneratedLink(documentId, link, projectUuid, "sign")
				}
			} catch {
				// Pre-generation is best-effort; click path will retry.
			} finally {
				preGenInFlightRef.current.delete(key)
			}
		},
		[getCachedSignLink, meetingId, onPreGeneratedLink]
	)

	const handleConfirmPlotDone = React.useCallback(async () => {
		const documentId = plotConfirmDocumentId
		if (!documentId || !meetingId) {
			setPlotConfirmDocumentId(null)
			return
		}

		setIsConfirmingPlot(true)
		try {
			await (orpcClient as any).session.markMeetingDocumentPlotted({
				meetingId,
				documentId,
			})

			setUserConfirmedPlottedDocumentIds(prev => {
				const next = new Set(prev)
				next.add(documentId)
				return next
			})

			await refetchDocumentSigners(documentId)

			toast.success("Document marked as plotted. Signing can now begin.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not confirm plotting."))
		} finally {
			setIsConfirmingPlot(false)
			setPlotConfirmDocumentId(null)
		}
	}, [meetingId, plotConfirmDocumentId, refetchDocumentSigners])

	const isSigningPending = Boolean(signingDocumentId || plottingDocumentId)

	const isLocallySigned = React.useCallback(
		(documentId: string) => localSignedDocumentIds.has(documentId),
		[localSignedDocumentIds]
	)

	return {
		plotConfirmDocumentId,
		setPlotConfirmDocumentId,
		plotConfirmDocumentName,
		isConfirmingPlot,
		plottingDocumentId,
		signingDocumentId,
		isSigningPending,
		isPlottingAction,
		handleSignClick,
		handleConfirmPlotDone,
		isDocumentPlotted,
		onPreGeneratedLink,
		preGenerateSignLink,
		isLocallySigned,
	}
}
