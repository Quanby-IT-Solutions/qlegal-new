"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Appointment, IenAttestationRole, ListIenAttestationsResponse } from "@repo/contracts"
import {
	meetingAttestationRoleForUser,
	notarialAttestationTextFor,
	requiresNotarialAttestation,
} from "@repo/contracts"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc, orpcClient } from "@/services/orpc/client"
import { extractDoconchainLink } from "@/features/appointments/lib/extract-doconchain-link"
import { openDoconchainTab } from "@/features/appointments/lib/open-doconchain-plot-window"

import { useRecordAppointmentIenAttestationMutation } from "./ien-attestation.hooks"
import { useAppointmentAttachmentsQuery } from "./meeting.hooks"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const POLL_MS = 800
const POPUP_MIN_OPEN_MS = 1500

export type MeetingSigningContext = {
	appointment?: Pick<
		Appointment,
		"id" | "enpId" | "clientId" | "notarizationType" | "sessionMode" | "kind"
	>
	currentUserId: string | undefined
}

export function useDocumentSigning(
	meetingId: string,
	isEnp: boolean,
	signingContext?: MeetingSigningContext
) {
	const queryClient = useQueryClient()
	const attachmentsQ = useAppointmentAttachmentsQuery(meetingId)
	const recordAttestation = useRecordAppointmentIenAttestationMutation()

	const [plotConfirmDocumentId, setPlotConfirmDocumentId] = React.useState<string | null>(null)
	const [signConfirmDocumentId, setSignConfirmDocumentId] = React.useState<string | null>(null)
	const [attestationDialog, setAttestationDialog] = React.useState<{
		documentId: string
		email: string
		role: IenAttestationRole
	} | null>(null)
	const [attestationAcknowledged, setAttestationAcknowledged] = React.useState(false)
	const [isSubmittingAttestation, setIsSubmittingAttestation] = React.useState(false)
	const [isConfirmingPlot, setIsConfirmingPlot] = React.useState(false)
	const [isConfirmingSign, setIsConfirmingSign] = React.useState(false)
	const [plottingDocumentId, setPlottingDocumentId] = React.useState<string | null>(null)
	const [signingDocumentId, setSigningDocumentId] = React.useState<string | null>(null)
	const [isPlottingAction, setIsPlottingAction] = React.useState(false)
	const [userConfirmedPlottedDocumentIds, setUserConfirmedPlottedDocumentIds] = React.useState(
		() => new Set<string>()
	)
	const [localSignedDocumentIds, setLocalSignedDocumentIds] = React.useState(
		() => new Set<string>()
	)

	const attestationDocumentId = attestationDialog?.documentId ?? null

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

	const documents = React.useMemo(() => {
		return ((attachmentsQ.data as { fileObjectId: string; documentName?: string | null }[] | undefined) ??
			[]
		).map(att => ({
			fileObjectId: att.fileObjectId,
			documentName: att.documentName?.trim() || null,
		}))
	}, [attachmentsQ.data])

	const attestationRequired = React.useMemo(() => {
		const apt = signingContext?.appointment
		if (!apt) return false
		return requiresNotarialAttestation({ kind: apt.kind, sessionMode: apt.sessionMode })
	}, [signingContext?.appointment])

	const plotConfirmDocumentName = React.useMemo(() => {
		if (!plotConfirmDocumentId) return null
		return documents.find(d => d.fileObjectId === plotConfirmDocumentId)?.documentName ?? null
	}, [plotConfirmDocumentId, documents])

	const signConfirmDocumentName = React.useMemo(() => {
		if (!signConfirmDocumentId) return null
		return documents.find(d => d.fileObjectId === signConfirmDocumentId)?.documentName ?? null
	}, [signConfirmDocumentId, documents])

	const attestationDocumentName = React.useMemo(() => {
		if (!attestationDocumentId) return null
		return documents.find(d => d.fileObjectId === attestationDocumentId)?.documentName ?? null
	}, [attestationDocumentId, documents])

	const attestationText = React.useMemo(() => {
		const apt = signingContext?.appointment
		const role = attestationDialog?.role
		if (!apt || !role) return ""
		return (
			notarialAttestationTextFor({
				notarizationType: apt.notarizationType,
				sessionMode: apt.sessionMode,
				role,
			}) ?? ""
		)
	}, [attestationDialog?.role, signingContext?.appointment])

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

	const tryOpenPlotConfirmDialog = React.useCallback(
		(documentId: string) => {
			if (plotConfirmTriggeredRef.current) return
			if (plotPopupDocumentIdRef.current !== documentId) return

			const elapsed = Date.now() - plotOpenedAtRef.current
			if (elapsed < POPUP_MIN_OPEN_MS) return

			const win = plotPopupWindowRef.current
			if (win && !win.closed) return

			plotConfirmTriggeredRef.current = true
			clearPlotWatchers()
			setPlotConfirmDocumentId(documentId)
			plotPopupDocumentIdRef.current = null
		},
		[clearPlotWatchers]
	)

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

	const tryOpenSignConfirmDialog = React.useCallback(
		(documentId: string) => {
			if (signMarkTriggeredRef.current) return
			if (signPopupDocumentIdRef.current !== documentId) return

			const elapsed = Date.now() - signPopupOpenedAtRef.current
			if (elapsed < POPUP_MIN_OPEN_MS) return

			const win = signPopupWindowRef.current
			if (win && !win.closed) return

			signMarkTriggeredRef.current = true
			clearSignWatchers()
			setSignConfirmDocumentId(documentId)
			signPopupDocumentIdRef.current = null
		},
		[clearSignWatchers]
	)

	const openDoconchainSigning = React.useCallback(
		async (email: string, documentId: string) => {
			clearSignWatchers()
			signMarkTriggeredRef.current = false
			setSigningDocumentId(documentId)

			try {
				const data = (await (orpcClient as any).session.initiateMeetingSigning({
					meetingId,
					documentId,
					email,
					isPlotting: false,
				})) as unknown

				let link = extractDoconchainLink(data)
				if (!link) {
					const fallback = (await (orpcClient as any).session.generateMeetingDocumentSignLink({
						meetingId,
						documentId,
						signerEmail: email,
					})) as { signLink: string }
					link = fallback.signLink
				}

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

				const onSignTabMaybeClosed = () => tryOpenSignConfirmDialog(documentId)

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
		[clearSignWatchers, meetingId, tryOpenSignConfirmDialog]
	)

	const resolveAttestationRole = React.useCallback(
		async (documentId: string): Promise<IenAttestationRole | null> => {
			const apt = signingContext?.appointment
			const userId = signingContext?.currentUserId
			if (!apt || !userId) return null

			const assignments = (await (orpcClient as any).session.listMeetingDocumentSignerAssignments({
				meetingId,
				documentId,
			})) as { signers: { userId: string; role: "notary" | "principal" | "witness" }[] }

			const witnessUserIds = assignments.signers
				.filter(s => s.role === "witness")
				.map(s => s.userId)

			return meetingAttestationRoleForUser({
				userId,
				enpUserId: apt.enpId,
				clientUserId: apt.clientId,
				witnessUserIds,
			})
		},
		[meetingId, signingContext?.appointment, signingContext?.currentUserId]
	)

	const userHasAttestation = React.useCallback(
		(
			documentId: string,
			role: IenAttestationRole,
			data: ListIenAttestationsResponse | undefined
		) => {
			const userId = signingContext?.currentUserId
			if (!userId || !data?.attestations) return false
			return data.attestations.some(a => a.userId === userId && a.role === role)
		},
		[signingContext?.currentUserId]
	)

	const handleSignClick = React.useCallback(
		async (email: string, documentId: string, isPlotting: boolean) => {
			const signerEmail = email?.trim()
			if (!signerEmail) {
				toast.error("Missing signer email.")
				return
			}

			if (isPlotting) {
				if (!isEnp) return

				clearPlotWatchers()
				plotConfirmTriggeredRef.current = false
				setIsPlottingAction(true)
				setPlottingDocumentId(documentId)

				try {
					const result = (await (orpcClient as any).session.initiateMeetingSigning({
						meetingId,
						documentId,
						email: signerEmail,
						isPlotting: true,
					})) as { link: string }
					const plotLink = extractDoconchainLink(result) ?? result.link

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

			try {
				if (attestationRequired && signingContext?.appointment) {
					const role = await resolveAttestationRole(documentId)
					if (role) {
						const list = (await queryClient.fetchQuery({
							...api.appointment.listIenAttestations.queryOptions({
								input: { id: meetingId, documentFileId: documentId },
							}),
						})) as ListIenAttestationsResponse

						if (!userHasAttestation(documentId, role, list)) {
							setAttestationAcknowledged(false)
							setAttestationDialog({ documentId, email: signerEmail, role })
							return
						}
					}
				}

				await openDoconchainSigning(signerEmail, documentId)
			} catch (e) {
				toast.error(getOrpcMutationErrorMessage(e, "Could not start document signing."))
			}
		},
		[
			attestationRequired,
			clearPlotWatchers,
			isEnp,
			meetingId,
			openDoconchainSigning,
			queryClient,
			resolveAttestationRole,
			signingContext?.appointment,
			tryOpenPlotConfirmDialog,
			userHasAttestation,
		]
	)

	const handleConfirmAttestation = React.useCallback(async () => {
		const pending = attestationDialog
		if (!pending || !attestationAcknowledged) return

		setIsSubmittingAttestation(true)
		try {
			await recordAttestation.mutateAsync({
				id: meetingId,
				documentFileId: pending.documentId,
				role: pending.role,
				acknowledged: true,
			})
			setAttestationDialog(null)
			setAttestationAcknowledged(false)
			await openDoconchainSigning(pending.email, pending.documentId)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not record your acknowledgment."))
		} finally {
			setIsSubmittingAttestation(false)
		}
	}, [
		attestationAcknowledged,
		attestationDialog,
		meetingId,
		openDoconchainSigning,
		recordAttestation,
	])

	const handleConfirmSignDone = React.useCallback(async () => {
		const documentId = signConfirmDocumentId
		if (!documentId || !meetingId) {
			setSignConfirmDocumentId(null)
			return
		}

		setIsConfirmingSign(true)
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
			const msg = getOrpcMutationErrorMessage(e, "")
			if (!/not found|forbidden/i.test(msg) && msg.length > 0) {
				toast.error(getOrpcMutationErrorMessage(e, "Could not update your signature status."))
			}
			signMarkTriggeredRef.current = false
		} finally {
			setIsConfirmingSign(false)
			setSignConfirmDocumentId(null)
		}
	}, [meetingId, refetchDocumentSigners, signConfirmDocumentId])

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
		signConfirmDocumentId,
		setSignConfirmDocumentId,
		signConfirmDocumentName,
		attestationDialog,
		setAttestationDialog,
		attestationDocumentName,
		attestationText,
		attestationAcknowledged,
		setAttestationAcknowledged,
		isSubmittingAttestation,
		handleConfirmAttestation,
		isConfirmingPlot,
		isConfirmingSign,
		plottingDocumentId,
		signingDocumentId,
		isSigningPending,
		isPlottingAction,
		handleSignClick,
		handleConfirmPlotDone,
		handleConfirmSignDone,
		isDocumentPlotted,
		isLocallySigned,
	}
}
