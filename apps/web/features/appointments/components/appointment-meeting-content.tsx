"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft01Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { ConnectionStateToast, LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	notarialAttestationTextFor,
	requiresNotarialAttestation,
	type Appointment,
	type AppointmentAttachment,
	type IenAttestationRole,
	type JoinTokenPayload,
	type MeetingEnbSignatureRequest,
	type MeetingEnbSigningStatus,
	type MeetingPaymentStatus,
	type MeetingRecording,
	type SessionChatMessage,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { orpc } from "@/services/orpc/client"
import { joinSessionRoom, leaveSessionRoom, subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useAppointmentQuery,
	useAppointmentStatusMutation,
	useIssueJoinTokenMutation,
} from "@/features/appointments/api/appointments.hooks"
import { useRecordAppointmentIenAttestationMutation } from "@/features/appointments/api/ien-attestation.hooks"
import {
	useAppointmentAttachmentsQuery,
	useDeleteMeetingRecordingMutation,
	useLinkMeetingRecordingMutation,
	useMeetingEnbSignatureRequestsQuery,
	useMeetingEnbSigningStatusQuery,
	useMeetingPaymentStatusQuery,
	useMeetingRecordingsQuery,
	useSessionChatQuery,
	useSignMeetingEnbEntryMutation,
	useStartMeetingEnbSigningMutation,
	useStartSessionRecordingMutation,
} from "@/features/appointments/api/meeting.hooks"
import { useIssueGuestJoinTokenMutation } from "@/features/appointments/api/session-guest.hooks"
import { useDocumentSigning } from "@/features/appointments/api/use-document-signing"
import { useMeetingPlotting } from "@/features/appointments/api/use-meeting-plotting"
import { buildEnbSignPageUrl } from "@/features/appointments/lib/enb-sign-page-url"
import { buildGuestMeetingPath } from "@/features/appointments/lib/guest-session-url"
import {
	hasRenLobbyAttestationAck,
	renLobbyAttestationStorageKey,
	renSessionAttestationRequired,
	resolveRenAttestationText,
	roleNeedsRenAttestation,
	writeRenLobbyAttestationAck,
} from "@/features/appointments/lib/ren-session-attestation"
import { uploadMeetingRecordingFile } from "@/features/appointments/lib/upload-appointment-file"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"
import { env } from "@/env"

import { clearJoinPayload, readJoinPayload, storeJoinPayload } from "../lib/livekit-join-storage"
import { canAccessMeetingLobby, MEETING_ENDED_BY_NOTARY_STORAGE_KEY } from "../lib/meeting-access"
import { GuestMeetingPrejoinChecks } from "./guest-meeting-prejoin-checks"
import { EnbSigningModal } from "./meeting/dialogs/enb-signing-modal"
import { NotarialAttestationDialog } from "./meeting/dialogs/notarial-attestation-dialog"
import { PlotConfirmDialog } from "./meeting/dialogs/plot-confirm-dialog"
import { SignConfirmDialog } from "./meeting/dialogs/sign-confirm-dialog"
import { EnbPrincipalHandoffPanel } from "./meeting/enb-principal-handoff-panel"
import { InviteGuestDialog } from "./meeting/invite-guest-dialog"
import { MeetingPaymentPanel } from "./meeting/meeting-payment-panel"
import { MeetingPaymentStatusStrip } from "./meeting/meeting-payment-status-strip"
import { MeetingRecorderButton } from "./meeting/meeting-recorder-button"
import { MeetingRecordingNoticeOverlay } from "./meeting/meeting-recording-notice-overlay"
import { MeetingRecordingStatusBanner } from "./meeting/meeting-recording-status-banner"
import { MeetingRenCountdown } from "./meeting/meeting-ren-countdown"
import { MeetingVideoStage } from "./meeting/meeting-video-stage"
import { SessionChatPanel } from "./meeting/session-chat-panel"
import { SessionDocumentsPanel } from "./meeting/session-documents-panel"
import { SessionParticipantsPanel } from "./meeting/session-participants-panel"
import { SessionRecordingsPanel } from "./meeting/session-recordings-panel"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export function AppointmentMeetingContent({
	appointmentId,
	guestInviteToken,
}: {
	appointmentId: string
	guestInviteToken?: string | null
}) {
	const router = useRouter()
	const queryClient = useQueryClient()
	const isGuestInvite = Boolean(guestInviteToken)
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const [payload, setPayload] = React.useState<JoinTokenPayload | null>(() =>
		readJoinPayload(appointmentId)
	)
	const isGuestParticipant = isGuestInvite || payload?.participantRole === "guest_signer"
	const aptQ = useAppointmentQuery(appointmentId)
	const issueJoin = useIssueJoinTokenMutation()
	const issueGuestJoin = useIssueGuestJoinTokenMutation()
	const startSession = useAppointmentStatusMutation()
	const recordingsQ = useMeetingRecordingsQuery(
		payload?.participantRole === "enp" ? appointmentId : undefined
	)
	const deleteRecording = useDeleteMeetingRecordingMutation(appointmentId)
	const linkRecording = useLinkMeetingRecordingMutation(appointmentId)
	const startSessionRecording = useStartSessionRecordingMutation()
	const [error, setError] = React.useState<string | null>(null)
	const [guestGeoOk, setGuestGeoOk] = React.useState(false)
	const [guestPrejoinReady, setGuestPrejoinReady] = React.useState(false)
	const authRedirectedRef = React.useRef(false)
	const guestPreparedRef = React.useRef(false)
	const endedLocallyRef = React.useRef(false)
	const sessionEndedRef = React.useRef(false)
	const [sessionEndedByEnp, setSessionEndedByEnp] = React.useState(false)
	const [inviteOpen, setInviteOpen] = React.useState(false)
	const [meetingSidebarTab, setMeetingSidebarTab] = React.useState("docs")
	const recordingStartRequestedRef = React.useRef(false)

	const apt = aptQ.data as Appointment | undefined
	const isEnp = payload?.participantRole === "enp"
	const isClient = payload?.participantRole === "client"
	const appointmentsHomeHref = (
		isGuestParticipant
			? "/dashboard"
			: isClient
				? bookAppointmentHref("appointments")
				: "/appointments?tab=sessions"
	) as Route
	const paymentQ = useMeetingPaymentStatusQuery(appointmentId)
	const paymentStatus = paymentQ.data as MeetingPaymentStatus | undefined
	const sessionFeesSatisfied =
		Boolean(apt?.bookingPaymentMethod) || Boolean(paymentStatus?.paid) || !paymentStatus?.required
	const paymentBlocked = Boolean(paymentStatus?.required && !sessionFeesSatisfied)
	const showClientPaymentTab =
		isClient && !apt?.bookingPaymentMethod && Boolean(paymentStatus?.required)
	const enbSigningQ = useMeetingEnbSigningStatusQuery(appointmentId, {
		enabled: Boolean(payload?.sessionRoomId),
		refetchInterval:
			isEnp && (apt?.enbSigningStatus ?? "not_started") !== "completed" ? 15_000 : false,
	})
	const enbRequestsQ = useMeetingEnbSignatureRequestsQuery(appointmentId, {
		enabled:
			Boolean(payload?.sessionRoomId) &&
			isEnp &&
			(apt?.enbSigningStatus ?? "not_started") === "active",
	})
	const startEnbSigning = useStartMeetingEnbSigningMutation(appointmentId)
	const signEnbEntry = useSignMeetingEnbEntryMutation(appointmentId)
	const [enbModalOpen, setEnbModalOpen] = React.useState(false)
	const [enbHandoffOpen, setEnbHandoffOpen] = React.useState(false)
	const [signingEnbRequestId, setSigningEnbRequestId] = React.useState<string | null>(null)
	const [enpAttestationOpen, setEnpAttestationOpen] = React.useState(false)
	const [enpAttestationAcknowledged, setEnpAttestationAcknowledged] = React.useState(false)
	const [isSubmittingEnpAttestation, setIsSubmittingEnpAttestation] = React.useState(false)
	const [signAttestationOpen, setSignAttestationOpen] = React.useState(false)
	const [signAttestationAcknowledged, setSignAttestationAcknowledged] = React.useState(false)
	const [isSubmittingSignAttestation, setIsSubmittingSignAttestation] = React.useState(false)
	const pendingSignAttestationRef = React.useRef<{
		email: string
		documentId: string
		role: IenAttestationRole
	} | null>(null)
	const [pendingSignAttestation, setPendingSignAttestation] = React.useState<{
		email: string
		documentId: string
		role: IenAttestationRole
	} | null>(null)
	const recordEnpAttestation = useRecordAppointmentIenAttestationMutation()
	const recordSignAttestation = useRecordAppointmentIenAttestationMutation()
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId)
	const enbSigningData = enbSigningQ.data as MeetingEnbSigningStatus | undefined
	const enbSigningStatus = enbSigningData?.status ?? apt?.enbSigningStatus ?? "not_started"
	const enbSigningComplete = enbSigningStatus === "completed"
	const canEndSession = enbSigningData?.canEndSession ?? false
	const myEnbPending = enbSigningData?.myPending ?? []
	const ienLiveUsesDoconchainPrincipalSignature =
		enbSigningData?.ienLiveUsesDoconchainPrincipalSignature === true
	/** DocOnChain IEN/REN: no party checkbox invites — ENB auto-records on ENP seal. */
	const enbModalPending = ienLiveUsesDoconchainPrincipalSignature ? [] : myEnbPending
	const enbSigningBlocked = isEnp
		? !(canEndSession || (ienLiveUsesDoconchainPrincipalSignature && enbSigningComplete))
		: !enbSigningComplete
	const principalEnbUrl = React.useMemo(() => buildEnbSignPageUrl(appointmentId), [appointmentId])
	const recordings = (recordingsQ.data as MeetingRecording[] | undefined) ?? []
	const documentSigning = useDocumentSigning(appointmentId)
	const documentPlotting = useMeetingPlotting(appointmentId)
	const signDialogOpen = Boolean(documentSigning.signConfirmDocumentId)
	const plotDialogOpen = Boolean(documentPlotting.plotConfirmDocumentId)

	function handleDeleteRecording(fileObjectId: string) {
		void deleteRecording.mutateAsync({ fileObjectId }).then(
			() => toast.success("Recording deleted."),
			e => toast.error(getOrpcMutationErrorMessage(e, "Could not delete recording."))
		)
	}

	function handleRecordingSaved(recording: {
		filename: string
		blob: Blob
		durationSeconds: number
	}) {
		if (!isEnp) return
		const file = new File([recording.blob], recording.filename, {
			type: recording.blob.type || "video/webm",
			lastModified: Date.now(),
		})
		void uploadMeetingRecordingFile({
			file,
			appointmentId,
			fileName: recording.filename,
		})
			.then(uploaded =>
				linkRecording.mutateAsync({
					fileObjectId: uploaded.fileObjectId,
					fileName: recording.filename,
				})
			)
			.then(
				() => toast.success("Recording added to this meeting."),
				e =>
					toast.error(
						getOrpcMutationErrorMessage(e, "Recording saved locally but was not uploaded.")
					)
			)
	}

	React.useEffect(() => {
		if (!payload?.sessionRoomId) return undefined
		const roomId = payload.sessionRoomId
		void joinSessionRoom(roomId).catch(error => {
			if (env.NODE_ENV === "development") {
				// eslint-disable-next-line no-console
				console.error("[qlegal-ws] Failed to join session room", { roomId, error })
				toast.warning("Could not join the realtime session room. Check the browser console.")
			}
		})
		return () => {
			leaveSessionRoom(roomId)
		}
	}, [payload?.sessionRoomId])

	const chatQ = useSessionChatQuery(payload?.sessionRoomId)

	React.useEffect(() => {
		if (!payload?.sessionRoomId) return undefined
		const roomId = payload.sessionRoomId
		const off = subscribeQlegalEvent("session:chat", event => {
			if (event.sessionRoomId !== roomId) return
			void chatQ.refetch()
		})
		return () => off()
	}, [payload?.sessionRoomId, chatQ])

	React.useEffect(() => {
		if (!payload?.sessionRoomId) return undefined
		const off = subscribeQlegalEvent("session:enb-signing", event => {
			if (event.appointmentId !== appointmentId) return
			void enbSigningQ.refetch()
			void aptQ.refetch()
			if (event.status === "completed" && isEnp) {
				toast.success("All signers finished notarial book signing. You may end the session.")
			}
		})
		return () => off()
	}, [appointmentId, aptQ, enbSigningQ, isEnp, payload?.sessionRoomId])

	React.useEffect(() => {
		if (!payload?.sessionRoomId) return undefined
		const off = subscribeQlegalEvent("session:meeting-signing-updated", event => {
			if (event.appointmentId !== appointmentId) return
			void enbSigningQ.refetch()
			void aptQ.refetch()
			void attachmentsQ.refetch()
			if (event.documentFileObjectId) {
				void queryClient.invalidateQueries({
					queryKey: api.session.listMeetingDocumentSigners.key({
						input: { meetingId: appointmentId, documentId: event.documentFileObjectId },
					}),
				})
				void queryClient.invalidateQueries({
					queryKey: api.session.listMeetingDocumentSignerAssignments.key({
						input: { meetingId: appointmentId, documentId: event.documentFileObjectId },
					}),
				})
			} else {
				void queryClient.invalidateQueries({ queryKey: api.session.key() })
			}
		})
		return () => off()
	}, [appointmentId, aptQ, attachmentsQ, enbSigningQ, payload?.sessionRoomId, queryClient])

	const assignedPrincipalCount = enbSigningData?.assignedPrincipalCount ?? 0
	const enbSignedPrincipalCount = enbSigningData?.enbSignedPrincipalCount ?? 0
	const documentSignedPrincipalCount = enbSigningData?.documentSignedPrincipalCount ?? 0
	const canStartEnbSigning = enbSigningData?.canStartEnbSigning ?? false
	const showCompleteNotarization =
		isEnp && !enbSigningComplete && !ienLiveUsesDoconchainPrincipalSignature
	const completeNotarizationDisabled =
		startEnbSigning.isPending || (enbSigningStatus === "not_started" && !canStartEnbSigning)
	const enbProgressTotal = Math.max(assignedPrincipalCount, 1)
	const attestationRequired = apt
		? requiresNotarialAttestation({ kind: apt.kind, sessionMode: apt.sessionMode })
		: false
	const renMeetingAttestationActive = Boolean(apt && renSessionAttestationRequired(apt))
	const enpAttestationText = React.useMemo(() => {
		if (!apt) return ""
		return (
			notarialAttestationTextFor({
				notarizationType: apt.notarizationType,
				sessionMode: apt.sessionMode,
				role: "enp",
			}) ?? ""
		)
	}, [apt])

	const signAttestationDocumentName = React.useMemo(() => {
		if (!pendingSignAttestation) return null
		const rows = (attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []
		return (
			rows.find(r => r.fileObjectId === pendingSignAttestation.documentId)?.documentName?.trim() ||
			null
		)
	}, [attachmentsQ.data, pendingSignAttestation])

	const signAttestationText = React.useMemo(() => {
		if (!apt || !pendingSignAttestation) return ""
		const rows = (attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []
		const attachment = rows.find(r => r.fileObjectId === pendingSignAttestation.documentId)
		const signingMode = attachment?.signingMode === "pre_signed" ? "pre_signed" : "live"
		return resolveRenAttestationText({
			notarizationType: apt.notarizationType,
			sessionMode: apt.sessionMode,
			role: pendingSignAttestation.role,
			signingMode,
		})
	}, [apt, attachmentsQ.data, pendingSignAttestation])

	const gatedDocumentSigning = React.useMemo(
		() => ({
			...documentSigning,
			handleSignClick: (
				email: string,
				documentId: string,
				role: IenAttestationRole = "principal"
			) => {
				void (async () => {
					if (
						!apt ||
						!renMeetingAttestationActive ||
						!roleNeedsRenAttestation({
							role,
							notarizationType: apt.notarizationType,
						})
					) {
						await documentSigning.handleSignClick(email, documentId, role)
						return
					}

					const lobbyAcked = hasRenLobbyAttestationAck(appointmentId, role)

					if (lobbyAcked) {
						try {
							await recordSignAttestation.mutateAsync({
								id: appointmentId,
								documentFileId: documentId,
								role,
								acknowledged: true,
							})
							await documentSigning.handleSignClick(email, documentId, role)
							return
						} catch (e) {
							toast.error(
								getOrpcMutationErrorMessage(e, "Could not record your notarial acknowledgment.")
							)
							return
						}
					}

					pendingSignAttestationRef.current = { email, documentId, role }
					setPendingSignAttestation({ email, documentId, role })
					setSignAttestationAcknowledged(false)
					setSignAttestationOpen(true)
				})()
			},
		}),
		[appointmentId, apt, documentSigning, recordSignAttestation, renMeetingAttestationActive]
	)

	async function recordEnpAttestationsForDocuments(): Promise<boolean> {
		const documentIds = ((attachmentsQ.data as AppointmentAttachment[] | undefined) ?? [])
			.filter(a => Boolean(a.quicksignProjectId) || a.signingMode === "pre_signed")
			.map(a => a.fileObjectId)
		if (!documentIds.length) {
			toast.error("No session documents found for notarial acknowledgment.")
			return false
		}
		for (const documentFileId of documentIds) {
			await recordEnpAttestation.mutateAsync({
				id: appointmentId,
				documentFileId,
				role: "enp",
				acknowledged: true,
			})
		}
		writeRenLobbyAttestationAck(renLobbyAttestationStorageKey(appointmentId, "enp"), true)
		return true
	}

	React.useEffect(() => {
		const off = subscribeQlegalEvent("appointments:updated", p => {
			if (p.appointmentId !== appointmentId || p.status !== "ended") return
			if (endedLocallyRef.current) {
				endedLocallyRef.current = false
				return
			}
			sessionEndedRef.current = true
			try {
				sessionStorage.setItem(MEETING_ENDED_BY_NOTARY_STORAGE_KEY, "1")
			} catch {
				/* ignore quota / private mode */
			}
			clearJoinPayload(appointmentId)
			router.replace(appointmentsHomeHref)
		})
		return () => off()
	}, [appointmentId, appointmentsHomeHref, router])

	React.useEffect(() => {
		const offPayment = subscribeQlegalEvent("appointments:payment-updated", p => {
			if (p.appointmentId !== appointmentId) return
			void paymentQ.refetch()
			if (p.status === "succeeded" && payload?.participantRole === "enp") {
				toast.success("Client payment received. You can end the session when ready.")
			}
			if (p.status === "succeeded" && isGuestParticipant) {
				toast.success("Session payment received. Notarized documents are now available.")
			}
		})
		return () => offPayment()
	}, [appointmentId, paymentQ, payload?.participantRole, isGuestParticipant])

	React.useEffect(() => {
		if (!isGuestInvite || sessionPending || session?.user?.id) return
		if (authRedirectedRef.current) return
		authRedirectedRef.current = true
		const returnPath = buildGuestMeetingPath(appointmentId, guestInviteToken!)
		savePostLoginRedirect(returnPath)
		router.replace(`/login?redirect=${encodeURIComponent(returnPath)}` as Route)
	}, [appointmentId, guestInviteToken, isGuestInvite, router, session?.user?.id, sessionPending])

	const preparedRef = React.useRef(false)
	React.useEffect(() => {
		preparedRef.current = false
		guestPreparedRef.current = false
		recordingStartRequestedRef.current = false
		setMeetingSidebarTab("docs")
	}, [appointmentId])

	async function prepareGuestJoin() {
		if (!guestInviteToken) return
		setError(null)
		const join = (await issueGuestJoin.mutateAsync({
			appointmentId,
			guestInviteToken,
		})) as JoinTokenPayload
		storeJoinPayload(appointmentId, join)
		setPayload(join)
	}

	React.useEffect(() => {
		let cancelled = false

		const cached = readJoinPayload(appointmentId)
		if (cached) {
			setPayload(cached)
			return undefined
		}

		if (isGuestInvite) {
			if (sessionPending || !session?.user?.id) return undefined
			if (!guestPrejoinReady) return undefined
			if (guestPreparedRef.current) return undefined
			guestPreparedRef.current = true
			;(async () => {
				try {
					await prepareGuestJoin()
				} catch (e) {
					guestPreparedRef.current = false
					if (cancelled) return
					setError(
						getOrpcMutationErrorMessage(
							e,
							"Could not join this meeting. Ask the notary to confirm the session is live."
						)
					)
				}
			})()
			return () => {
				cancelled = true
			}
		}

		if (!apt || !canAccessMeetingLobby(apt)) return undefined

		if (preparedRef.current) return undefined
		preparedRef.current = true
		;(async () => {
			try {
				setError(null)
				if (apt.status === "confirmed") {
					await startSession.mutateAsync({ id: appointmentId, status: "in_session" })
				}
				const join = (await issueJoin.mutateAsync(appointmentId)) as JoinTokenPayload
				if (cancelled) return
				storeJoinPayload(appointmentId, join)
				setPayload(join)
			} catch (e) {
				preparedRef.current = false
				if (!cancelled) {
					setError(
						getOrpcMutationErrorMessage(
							e,
							"Could not prepare the meeting connection. Confirm LiveKit env on the API and identity checks, or open the session lobby first."
						)
					)
				}
			}
		})()

		return () => {
			cancelled = true
		}
		// We intentionally key off appointment identity/status only.
		// Mutation objects can be unstable between renders and trigger update loops.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [
		appointmentId,
		apt?.id,
		apt?.status,
		guestInviteToken,
		guestPrejoinReady,
		isGuestInvite,
		session?.user?.id,
		sessionPending,
	])

	React.useEffect(() => {
		if (!isGuestInvite || !guestPrejoinReady || !session?.user?.id) return
		if (readJoinPayload(appointmentId)) return
		guestPreparedRef.current = false
	}, [appointmentId, guestPrejoinReady, isGuestInvite, session?.user?.id])

	function onLeave() {
		if (!isGuestParticipant && paymentBlocked && isClient) {
			toast.error("Complete QRPH payment in the Payment tab before leaving the meeting.")
			return
		}
		if (!isGuestParticipant && paymentBlocked && isEnp) {
			toast.error("The client must complete QRPH payment before you can leave the meeting.")
			return
		}
		clearJoinPayload(appointmentId)
		router.push(appointmentsHomeHref)
	}

	function onDisconnected() {
		if (sessionEndedRef.current) return
		onLeave()
	}

	function startRecordingAfterConnect() {
		if (!payload?.sessionRoomId || recordingStartRequestedRef.current) return
		recordingStartRequestedRef.current = true
		void joinSessionRoom(payload.sessionRoomId)
			.catch(() => undefined)
			.then(() => startSessionRecording.mutateAsync(payload.sessionRoomId))
			.catch(e => {
				recordingStartRequestedRef.current = false
				toast.error(getOrpcMutationErrorMessage(e, "Could not start session recording."))
			})
	}

	async function runStartEnbSigning() {
		const wasAlreadyActive = enbSigningStatus === "active"
		const result = await startEnbSigning.mutateAsync()
		const usesDoconchainSignature = result.ienLiveUsesDoconchainPrincipalSignature === true
		if (result.status === "completed") {
			toast.success("ENB signing complete. You may end the session.")
		} else if (wasAlreadyActive) {
			toast.info(
				usesDoconchainSignature
					? "Notarial book is ready. Party DocOnChain signatures record automatically when you seal as ENP."
					: "Signing prompts emailed again to participants who have not signed yet."
			)
		} else if (usesDoconchainSignature) {
			toast.success(
				"Notarization opened. Seal as ENP to finish — party DocOnChain signatures are recorded on the notarial book automatically."
			)
		} else {
			toast.success(
				"Notarization started. Principals can scan the QR code or use the email link to sign the notarial book."
			)
		}
	}

	async function onCompleteNotarization() {
		if (attestationRequired && enbSigningStatus === "not_started") {
			const lobbyAcked = hasRenLobbyAttestationAck(appointmentId, "enp")
			if (lobbyAcked) {
				setIsSubmittingEnpAttestation(true)
				try {
					if (!(await recordEnpAttestationsForDocuments())) return
					await runStartEnbSigning()
				} catch (e) {
					toast.error(
						getOrpcMutationErrorMessage(
							e,
							"Could not start ENB signing. At least one principal must finish signing the document first."
						)
					)
				} finally {
					setIsSubmittingEnpAttestation(false)
				}
				return
			}
			setEnpAttestationAcknowledged(false)
			setEnpAttestationOpen(true)
			return
		}

		try {
			await runStartEnbSigning()
		} catch (e) {
			toast.error(
				getOrpcMutationErrorMessage(
					e,
					"Could not start ENB signing. At least one principal must finish signing the document first."
				)
			)
		}
	}

	async function onConfirmEnpAttestation() {
		if (!enpAttestationAcknowledged) return

		setIsSubmittingEnpAttestation(true)
		try {
			if (!(await recordEnpAttestationsForDocuments())) return
			setEnpAttestationOpen(false)
			setEnpAttestationAcknowledged(false)
			await runStartEnbSigning()
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not record your acknowledgment."))
		} finally {
			setIsSubmittingEnpAttestation(false)
		}
	}

	async function onConfirmSignAttestation() {
		const pending = pendingSignAttestationRef.current ?? pendingSignAttestation
		if (!pending || !signAttestationAcknowledged) return

		setIsSubmittingSignAttestation(true)
		try {
			await recordSignAttestation.mutateAsync({
				id: appointmentId,
				documentFileId: pending.documentId,
				role: pending.role,
				acknowledged: true,
			})
			writeRenLobbyAttestationAck(renLobbyAttestationStorageKey(appointmentId, pending.role), true)
			setSignAttestationOpen(false)
			setPendingSignAttestation(null)
			pendingSignAttestationRef.current = null
			setSignAttestationAcknowledged(false)
			await documentSigning.handleSignClick(pending.email, pending.documentId, pending.role)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not record your acknowledgment."))
		} finally {
			setIsSubmittingSignAttestation(false)
		}
	}

	async function onSignEnbEntry(
		requestId: string,
		acknowledgment: string,
		signatureImageData: string | undefined
	) {
		setSigningEnbRequestId(requestId)
		try {
			const result = await signEnbEntry.mutateAsync({
				requestId,
				signatureAcknowledgment: acknowledgment,
				signatureImageData,
			})
			if (result.status.pendingCount === 0) {
				setEnbModalOpen(false)
				toast.success("Thank you — your ENB entries are signed.")
			} else {
				toast.success("Entry signed. Please sign the remaining entries.")
			}
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not sign the ENB entry."))
		} finally {
			setSigningEnbRequestId(null)
		}
	}

	async function onEndSessionForEnp() {
		if (paymentBlocked) {
			toast.error("The client must complete QRPH payment before you can end the session.")
			return
		}
		if (enbSigningBlocked) {
			toast.error(
				ienLiveUsesDoconchainPrincipalSignature
					? "Wait for all document signatures (including your ENP seal) to finish before ending the session."
					: canEndSession
						? "Complete notarization before ending the session."
						: enbSigningStatus === "active"
							? "All signers must finish document and notarial book signing before you can end the session."
							: "Use Complete notarization to open notarial book signing before ending the session."
			)
			return
		}
		endedLocallyRef.current = true
		sessionEndedRef.current = true
		try {
			await startSession.mutateAsync({ id: appointmentId, status: "ended" })
			toast.success(
				"Meeting ended. Fully signed instruments are added to your notarial registry in signing order, with notarized PDFs from DocOnChain when available."
			)
			clearJoinPayload(appointmentId)
			setSessionEndedByEnp(true)
		} catch (e) {
			endedLocallyRef.current = false
			sessionEndedRef.current = false
			toast.error(getOrpcMutationErrorMessage(e, "Could not end the meeting."))
		}
	}

	if (isGuestInvite && sessionPending) {
		return <p className="text-muted-foreground text-sm">Checking sign-in…</p>
	}

	if (isGuestInvite && !session?.user?.id) {
		return <p className="text-muted-foreground text-sm">Redirecting to sign in…</p>
	}

	if (isGuestInvite && guestInviteToken && !guestPrejoinReady) {
		return (
			<GuestMeetingPrejoinChecks
				appointmentId={appointmentId}
				guestInviteToken={guestInviteToken}
				geoOk={guestGeoOk}
				errorMessage={error}
				onGeoVerifiedChange={setGuestGeoOk}
				onAllStepsReady={setGuestPrejoinReady}
			/>
		)
	}

	if (!isGuestParticipant && aptQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading meeting…</p>
	}
	if (!isGuestParticipant && (aptQ.isError || !apt)) {
		return (
			<div className="space-y-4">
				<p className="text-destructive text-sm">We could not load this appointment.</p>
				<Link href={appointmentsHomeHref} className={buttonVariants({ variant: "outline" })}>
					Back
				</Link>
			</div>
		)
	}
	if (sessionEndedByEnp || (isEnp && apt?.status === "ended")) {
		return (
			<EnpSessionEndedPanel
				sessionTitle={apt?.title ?? "Notarization session"}
				appointmentsHref={appointmentsHomeHref}
			/>
		)
	}
	if (!isGuestParticipant && apt && !canAccessMeetingLobby(apt)) {
		return (
			<div className="space-y-4">
				<p className="text-muted-foreground text-sm">
					This meeting link is not active for the current time window.
				</p>
				<Link href={appointmentsHomeHref} className={buttonVariants({ variant: "outline" })}>
					Back
				</Link>
			</div>
		)
	}
	if (
		(!payload?.token || !payload.livekitUrl?.trim()) &&
		(issueJoin.isPending || issueGuestJoin.isPending || startSession.isPending)
	) {
		return (
			<p className="text-muted-foreground px-4 py-8 text-sm">
				{isGuestInvite ? "Joining meeting…" : "Connecting…"}
			</p>
		)
	}
	if (error || !payload?.token || !payload.livekitUrl?.trim()) {
		return (
			<div className="mx-auto max-w-xl space-y-4 px-4 py-8">
				<p className="text-destructive text-sm">
					{error ??
						(isGuestInvite
							? "Could not join the meeting. Ask the notary for a new invite link."
							: "Missing join credentials. Open the session lobby first.")}
				</p>
				{!isGuestInvite ? (
					<>
						<p className="text-muted-foreground text-xs">
							Tips: set <span className="font-mono">LIVEKIT_URL</span>,{" "}
							<span className="font-mono">LIVEKIT_API_KEY</span>, and{" "}
							<span className="font-mono">LIVEKIT_API_SECRET</span> on the backend. For local dev
							without Hyperverge / ENP IDV gates, try{" "}
							<span className="font-mono">SESSION_DEV_RELAX_IDENTITY=true</span> (development only).
						</p>
						<Link
							href={`/appointments/${appointmentId}/lobby` as Route}
							className={buttonVariants({ variant: "outline" })}
						>
							Open session lobby
						</Link>
					</>
				) : (
					<Button
						type="button"
						variant="outline"
						onClick={() => {
							guestPreparedRef.current = false
							setGuestPrejoinReady(false)
							setGuestGeoOk(false)
							setError(null)
							void prepareGuestJoin().catch(e => {
								setError(getOrpcMutationErrorMessage(e, "Could not join the meeting."))
							})
						}}
					>
						Try again
					</Button>
				)}
			</div>
		)
	}

	const roleLabel =
		payload.participantRole === "enp"
			? "ENP"
			: payload.participantRole === "guest_signer"
				? "Guest"
				: "Principal"

	// NOTE: `meetingEndsAt` is a newer backend field; keep the UI tolerant during package rebuilds.
	const meetingEndsAt = (payload as JoinTokenPayload & { meetingEndsAt?: string | null })
		.meetingEndsAt

	return (
		<div className="mx-[calc(50%-50vw)] w-screen max-w-[100vw] min-w-0 shrink-0 overflow-x-hidden px-4 pt-4 pb-6 sm:px-6 sm:pt-5 lg:px-8 lg:pt-6">
			<div className="flex flex-col gap-4 sm:gap-5">
				<div className="flex flex-wrap items-center justify-between gap-3 border-b pt-0.5 pb-4">
					<div className="flex min-w-0 flex-wrap items-center gap-3">
						<span className="relative size-8 shrink-0">
							<Image
								src={LANDING_BRAND.logoSrc3dGold}
								alt=""
								width={32}
								height={32}
								className="size-8 object-contain dark:hidden"
								aria-hidden
							/>
							<Image
								src={LANDING_BRAND.logoSrc3dLight}
								alt=""
								width={32}
								height={32}
								className="hidden size-8 object-contain dark:block"
								aria-hidden
							/>
						</span>
						<div className="min-w-0 leading-tight">
							<p className="landing-display truncate text-sm font-semibold tracking-tight">
								{LANDING_BRAND.name}
							</p>
							<p className="text-accent truncate text-[10px] font-semibold tracking-[0.14em] uppercase">
								Live session
							</p>
						</div>
						<Link
							href={appointmentsHomeHref}
							className={cn(
								buttonVariants({ variant: "ghost", size: "sm" }),
								"inline-flex shrink-0"
							)}
							title={isGuestParticipant ? "Return to dashboard" : "Return to appointments list"}
						>
							{isGuestParticipant ? "← Dashboard" : "← Appointments"}
						</Link>
						<div className="min-w-0">
							<h1 className="truncate text-sm font-semibold">{apt?.title ?? "Live session"}</h1>
							<p className="text-muted-foreground truncate text-xs">Encrypted meeting room</p>
						</div>
						<Badge variant="secondary">{roleLabel}</Badge>
						{payload.sessionRoomId ? (
							<MeetingRecordingStatusBanner sessionRoomId={payload.sessionRoomId} />
						) : null}
						<span className="text-muted-foreground truncate text-xs" title={payload.displayName}>
							{payload.displayName}
						</span>
					</div>
					<div className="flex shrink-0 flex-wrap items-center gap-2">
						{isEnp ? (
							<Button
								variant="secondary"
								size="sm"
								onClick={() => setInviteOpen(true)}
								title="Invite a principal or witness by email or link"
							>
								Invite guest
							</Button>
						) : null}
						{myEnbPending.length > 0 &&
						enbSigningStatus === "active" &&
						!ienLiveUsesDoconchainPrincipalSignature ? (
							<Button
								variant="default"
								size="sm"
								onClick={() => setEnbModalOpen(true)}
								title="Open the notarial book signing pad"
							>
								Sign notarial book
								{myEnbPending.length > 1 ? ` (${myEnbPending.length})` : ""}
							</Button>
						) : null}
						{showCompleteNotarization ? (
							<Button
								variant="default"
								size="sm"
								disabled={completeNotarizationDisabled}
								onClick={() => void onCompleteNotarization()}
								title={
									enbSigningStatus === "active"
										? "Open notarial book signing for principals who finished the document, or re-send prompts"
										: canStartEnbSigning
											? "Open notarial book signing for principals who have finished the document"
											: "Waiting for at least one principal to finish signing the document"
								}
							>
								{startEnbSigning.isPending
									? "Starting…"
									: enbSigningStatus === "active"
										? `ENB signing (${enbSignedPrincipalCount}/${enbProgressTotal})`
										: documentSignedPrincipalCount > 0
											? `Complete notarization (${documentSignedPrincipalCount}/${enbProgressTotal} doc signed)`
											: "Complete notarization"}
							</Button>
						) : null}
						{isEnp &&
						enbSigningStatus === "active" &&
						!enbSigningComplete &&
						!ienLiveUsesDoconchainPrincipalSignature ? (
							<Button
								variant="outline"
								size="sm"
								onClick={() => setEnbHandoffOpen(true)}
								title="Show QR code and signing link for in-person principals"
							>
								QR / signing link
							</Button>
						) : null}
						{isEnp ? (
							<Button
								variant="destructive"
								size="sm"
								disabled={startSession.isPending || paymentBlocked || enbSigningBlocked}
								onClick={() => void onEndSessionForEnp()}
								title={
									paymentBlocked
										? "Client must complete QRPH payment before ending the session"
										: enbSigningBlocked
											? "All signers — including you — must finish document and notarial book signing"
											: "End the meeting for everyone and register completed acts"
								}
							>
								End session
							</Button>
						) : null}
						<Button
							variant="outline"
							size="sm"
							onClick={onLeave}
							title={
								!isGuestParticipant && paymentBlocked && (isClient || isEnp)
									? "Complete QRPH payment before leaving"
									: "Leave and clear join credentials"
							}
						>
							Leave meeting
						</Button>
						{isEnp ? (
							<MeetingRecorderButton
								appointmentId={appointmentId}
								sessionRoomId={payload.sessionRoomId}
								filenameSuffix={payload.displayName}
								autoStart
								onRecordingSaved={handleRecordingSaved}
							/>
						) : null}
					</div>
				</div>

				{/* <p className="text-muted-foreground text-xs">
					Camera/mic/screen and in-room controls use the LiveKit bar (tooltips appear on hover).
					Session chat below is persisted on the server.
					{isEnp ? (
						<>
							{" "}
							As the notary, use <span className="text-foreground font-medium">
								Record meeting
							</span>{" "}
							above to capture the session — the video file saves to your device for your notarial
							record.
						</>
					) : null}
				</p> */}

				{isEnp && paymentStatus?.required && paymentStatus.totalFeePhp > 0 ? (
					<MeetingPaymentStatusStrip paymentStatus={paymentStatus} role="enp" />
				) : null}

				<div className="border-border/60 bg-muted/40 text-muted-foreground rounded-md border px-3 py-2 text-xs leading-relaxed">
					<span className="text-foreground font-medium">Note:</span> A stable internet speed of at
					least <span className="text-foreground font-medium">2 Mbps</span> and{" "}
					<span className="text-foreground font-medium">HD (1280×720) video</span> is recommended
					for a smooth session and video recording.
				</div>

				<div className="ring-border bg-background h-[min(85vh,calc(100vh-10rem))] min-h-[380px] min-w-0 overflow-hidden rounded-xl border shadow-md lg:min-h-[420px]">
					<LiveKitRoom
						serverUrl={payload.livekitUrl}
						token={payload.token}
						connect
						audio
						video
						onConnected={startRecordingAfterConnect}
						onDisconnected={onDisconnected}
						onError={e => setError(getOrpcMutationErrorMessage(e, "Meeting connection error."))}
						className="flex h-full min-h-0 min-w-0 flex-col [&_.lk-connection-state]:z-50"
					>
						<ConnectionStateToast />
						<RoomAudioRenderer />
						<div className="flex min-h-0 min-w-0 flex-1 flex-col gap-0 overflow-x-hidden lg:flex-row">
							<div
								data-lk-theme="default"
								className="[&_.lk-control-bar]:bg-background/95 [&_.lk-track-toggle]:border-border [&_.lk-track-toggle]:bg-background relative flex min-h-[320px] min-w-0 flex-1 flex-col overflow-hidden bg-black lg:min-h-0 [&_.lk-chat-toggle]:rounded-md [&_.lk-chat-toggle]:text-xs [&_.lk-control-bar]:shrink-0 [&_.lk-control-bar]:gap-1 [&_.lk-control-bar]:border-t [&_.lk-control-bar]:border-white/10 [&_.lk-control-bar]:px-2 [&_.lk-control-bar]:py-2 [&_.lk-grid-layout]:h-full [&_.lk-grid-layout]:min-h-0 [&_.lk-grid-layout]:flex-1 [&_.lk-participant-tile]:h-full [&_.lk-participant-tile]:min-h-0 [&_.lk-participant-tile_video]:h-full [&_.lk-participant-tile_video]:w-full [&_.lk-participant-tile_video]:object-cover [&_.lk-track-toggle]:rounded-md [&_.lk-video-conference]:h-full [&_.lk-video-conference-inner]:h-full"
							>
								<div className="pointer-events-none absolute inset-x-3 top-2 z-[1] flex gap-2 text-[10px] text-white/70">
									<span title="Camera and screen share in a single grid">Conference view</span>
								</div>
								<div className="absolute top-2 right-3 z-[1]">
									<MeetingRenCountdown meetingEndsAt={meetingEndsAt} />
								</div>
								<MeetingVideoStage />
							</div>
							<div className="bg-background border-border flex h-full min-h-0 w-full shrink-0 flex-col overflow-hidden border-t px-3 py-3 lg:w-[22rem] lg:border-t-0 lg:border-l xl:w-[23rem]">
								<Tabs
									value={meetingSidebarTab}
									onValueChange={setMeetingSidebarTab}
									className="flex min-h-0 flex-1 flex-col gap-2"
								>
									<TabsList
										className={cn(
											"grid h-auto w-full shrink-0 gap-1 p-1",
											isGuestParticipant ? "grid-cols-4" : isClient ? "grid-cols-5" : "grid-cols-4"
										)}
									>
										<TabsTrigger value="participants" className="text-xs">
											Participants
										</TabsTrigger>
										<TabsTrigger value="chat" className="text-xs">
											Chat
										</TabsTrigger>
										<TabsTrigger value="docs" className="text-xs">
											<span className="inline-flex items-center gap-1">
												Docs
												{isEnp && paymentStatus?.required && paymentStatus.totalFeePhp > 0 ? (
													<span
														className={cn(
															"size-1.5 shrink-0 rounded-full",
															sessionFeesSatisfied ? "bg-emerald-500" : "bg-amber-500"
														)}
														title={
															sessionFeesSatisfied
																? apt?.bookingPaymentMethod === "cash"
																	? "Client will pay cash in person"
																	: "Client payment received"
																: "Awaiting client payment"
														}
														aria-hidden
													/>
												) : null}
											</span>
										</TabsTrigger>
										{showClientPaymentTab ? (
											<TabsTrigger value="payment" className="text-xs">
												Payment
											</TabsTrigger>
										) : null}
										<TabsTrigger value="recordings" className="text-xs">
											Recordings
										</TabsTrigger>
									</TabsList>
									<TabsContent
										value="participants"
										className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
									>
										<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain">
											<SessionParticipantsPanel selfDisplayName={payload.displayName} />
										</div>
									</TabsContent>
									<TabsContent
										value="chat"
										keepMounted
										className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
									>
										<SessionChatPanel
											sessionRoomId={payload.sessionRoomId}
											selfDisplayHint={payload.displayName}
											messages={(chatQ.data as SessionChatMessage[] | undefined) ?? []}
											isLoading={chatQ.isLoading}
										/>
									</TabsContent>
									<TabsContent
										value="docs"
										className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-3 pt-0.5 pb-2"
									>
										<SessionDocumentsPanel
											appointmentId={appointmentId}
											isEnp={isEnp}
											isClient={isClient}
											isGuestParticipant={isGuestParticipant}
											paymentStatus={paymentStatus}
											documentSigning={gatedDocumentSigning}
											documentPlotting={documentPlotting}
										/>
									</TabsContent>
									{showClientPaymentTab ? (
										<TabsContent
											value="payment"
											className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
										>
											<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain">
												<MeetingPaymentPanel
													appointmentId={appointmentId}
													isClient={isClient}
													isEnp={isEnp}
												/>
											</div>
										</TabsContent>
									) : null}
									<TabsContent
										value="recordings"
										className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
									>
										<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain">
											<SessionRecordingsPanel
												recordings={recordings}
												getRecordingHref={fileObjectId =>
													`${env.NEXT_PUBLIC_API_BASE_URL.replace(
														/\/$/,
														""
													)}/v1/files/${encodeURIComponent(fileObjectId)}`
												}
												onDeleteRecording={isEnp ? handleDeleteRecording : undefined}
												isDeletingRecording={fileObjectId =>
													deleteRecording.isPending &&
													deleteRecording.variables?.fileObjectId === fileObjectId
												}
											/>
										</div>
									</TabsContent>
								</Tabs>
							</div>
						</div>
					</LiveKitRoom>
				</div>
			</div>

			<SignConfirmDialog
				open={signDialogOpen}
				onOpenChange={open => {
					if (!open && !documentSigning.isConfirmingSign) {
						documentSigning.setSignConfirmDocumentId(null)
					}
				}}
				documentName={documentSigning.signConfirmDocumentName}
				isConfirming={documentSigning.isConfirmingSign}
				onConfirm={() => void documentSigning.handleConfirmSignDone()}
			/>

			<PlotConfirmDialog
				open={plotDialogOpen}
				onOpenChange={open => {
					if (!open && !documentPlotting.isConfirmingPlot) {
						documentPlotting.setPlotConfirmDocumentId(null)
					}
				}}
				documentName={documentPlotting.plotConfirmDocumentName}
				isConfirming={documentPlotting.isConfirmingPlot}
				onConfirm={() => void documentPlotting.handleConfirmPlotDone()}
			/>

			<NotarialAttestationDialog
				open={enpAttestationOpen}
				onOpenChange={open => {
					if (!open && !isSubmittingEnpAttestation) {
						setEnpAttestationOpen(false)
						setEnpAttestationAcknowledged(false)
					}
				}}
				role="enp"
				notarizationType={apt?.notarizationType ?? "acknowledgment"}
				attestationText={enpAttestationText}
				documentName={null}
				acknowledged={enpAttestationAcknowledged}
				onAcknowledgedChange={setEnpAttestationAcknowledged}
				isSubmitting={isSubmittingEnpAttestation}
				confirmLabel="Complete notarization"
				description="After at least one principal has signed the document, confirm the legal statement below to open notarial book signing. Party DocOnChain signatures are recorded on the book automatically when you seal as ENP."
				onConfirm={() => void onConfirmEnpAttestation()}
			/>

			<NotarialAttestationDialog
				open={signAttestationOpen}
				onOpenChange={open => {
					if (!open && !isSubmittingSignAttestation) {
						setSignAttestationOpen(false)
						setPendingSignAttestation(null)
						pendingSignAttestationRef.current = null
						setSignAttestationAcknowledged(false)
					}
				}}
				role={pendingSignAttestation?.role ?? "principal"}
				notarizationType={apt?.notarizationType ?? "acknowledgment"}
				attestationText={signAttestationText}
				documentName={signAttestationDocumentName}
				acknowledged={signAttestationAcknowledged}
				onAcknowledgedChange={setSignAttestationAcknowledged}
				isSubmitting={isSubmittingSignAttestation}
				confirmLabel="Continue to sign"
				onConfirm={() => void onConfirmSignAttestation()}
			/>

			{!ienLiveUsesDoconchainPrincipalSignature ? (
				<Dialog open={enbHandoffOpen} onOpenChange={setEnbHandoffOpen}>
					<DialogContent className="max-w-sm">
						<DialogHeader>
							<DialogTitle>Principal notarial book signing</DialogTitle>
							<DialogDescription>
								Share this with principals who are in the room — no need to open email.
							</DialogDescription>
						</DialogHeader>
						<EnbPrincipalHandoffPanel signUrl={principalEnbUrl} principalLabel="the principal" />
					</DialogContent>
				</Dialog>
			) : null}

			<EnbSigningModal
				open={enbModalOpen && enbModalPending.length > 0}
				onOpenChange={setEnbModalOpen}
				pending={enbModalPending}
				signingRequestId={signingEnbRequestId}
				attestationRequired={attestationRequired}
				notarizationType={apt?.notarizationType ?? "acknowledgment"}
				sessionMode={apt?.sessionMode ?? "remote"}
				useDoconchainPrincipalSignature={false}
				onSign={(requestId, acknowledgment, signatureImageData) =>
					void onSignEnbEntry(requestId, acknowledgment, signatureImageData)
				}
			/>

			{isEnp ? (
				<InviteGuestDialog
					appointmentId={appointmentId}
					open={inviteOpen}
					onOpenChange={setInviteOpen}
				/>
			) : null}

			<MeetingRecordingNoticeOverlay
				sessionRoomId={payload.sessionRoomId}
				isEnp={isEnp}
				selfUserId={session?.user?.id ?? null}
				onLeave={onLeave}
			/>
		</div>
	)
}

function EnpSessionEndedPanel({
	sessionTitle,
	appointmentsHref,
}: {
	sessionTitle: string
	appointmentsHref: Route
}) {
	return (
		<main className="bg-muted/20 relative isolate flex min-h-dvh items-center justify-center overflow-hidden px-4 py-12 sm:px-6">
			<div
				aria-hidden="true"
				className="bg-primary/10 absolute top-[-10rem] left-1/2 -z-10 size-80 -translate-x-1/2 rounded-full blur-3xl"
			/>
			<div
				aria-hidden="true"
				className="absolute right-[-8rem] bottom-[-10rem] -z-10 size-72 rounded-full bg-emerald-500/10 blur-3xl"
			/>

			<section className="bg-card ring-border/70 w-full max-w-2xl overflow-hidden rounded-3xl shadow-xl ring-1">
				<div className="from-primary/10 via-background relative bg-linear-to-br to-emerald-500/10 px-6 py-10 text-center sm:px-10 sm:py-12">
					<div className="bg-background ring-primary/15 mx-auto mb-5 flex size-16 items-center justify-center rounded-2xl shadow-sm ring-1">
						<HugeiconsIcon
							icon={CheckmarkCircle02Icon}
							className="size-9 text-emerald-600 dark:text-emerald-400"
							strokeWidth={1.8}
						/>
					</div>
					<Badge
						variant="outline"
						className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
					>
						Session complete
					</Badge>
					<h1 className="text-foreground mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">
						The meeting has ended
					</h1>
					<p className="text-muted-foreground mx-auto mt-3 max-w-lg text-sm leading-6 sm:text-base">
						<span className="text-foreground font-medium">{sessionTitle}</span> was closed
						successfully for everyone in the session.
					</p>
				</div>

				<div className="space-y-6 px-6 py-7 sm:px-10 sm:py-8">
					<div className="bg-muted/50 rounded-2xl border p-5">
						<h2 className="text-foreground text-sm font-semibold">What happens next</h2>
						<ul className="text-muted-foreground mt-3 space-y-3 text-sm leading-5">
							<li className="flex gap-3">
								<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
								<span>Completed notarial acts are recorded in signing order.</span>
							</li>
							<li className="flex gap-3">
								<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
								<span>
									Fully signed instruments and available notarized PDFs are added to your notarial
									registry.
								</span>
							</li>
							<li className="flex gap-3">
								<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
								<span>You can review this completed session from your appointments.</span>
							</li>
						</ul>
					</div>

					<div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
						<Link
							href={appointmentsHref}
							className={buttonVariants({ variant: "outline", size: "lg" })}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
							Back to appointments
						</Link>
						<Link href={"/registry" as Route} className={buttonVariants({ size: "lg" })}>
							Open notarial registry
						</Link>
					</div>
				</div>
			</section>
		</main>
	)
}
