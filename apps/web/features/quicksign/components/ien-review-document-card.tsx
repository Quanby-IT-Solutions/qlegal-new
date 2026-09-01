"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, Message01FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	witnessAttestationApplies,
	type ListMeetingDocumentSignersResult,
	type MeetingEnbSigningStatus,
	type QuicksignProject,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import {
	useListMeetingDocumentSignersQuery,
	useMeetingEnbSigningStatusQuery,
	useMeetingSigningUpdatedSync,
} from "@/features/appointments/api/meeting.hooks"
import {
	clearEnpSignPending,
	useIenEnpSignCompletion,
} from "@/features/appointments/api/use-ien-enp-sign-completion"
import { PlotConfirmDialog } from "@/features/appointments/components/meeting/dialogs/plot-confirm-dialog"
import { SignConfirmDialog } from "@/features/appointments/components/meeting/dialogs/sign-confirm-dialog"
import { EnbPrincipalHandoffPanel } from "@/features/appointments/components/meeting/enb-principal-handoff-panel"
import {
	closeDoconchainTab,
	openDoconchainPendingTab,
} from "@/features/appointments/lib/open-doconchain-plot-window"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import {
	useFinalizeQuicksignMutation,
	useInitiateQuicksignSigningMutation,
	useQuicksignProjectQuery,
	useSetQuicksignWitnessesMutation,
} from "../api/quicksign.hooks"
import { useQuicksignPlotting } from "../api/use-quicksign-plotting"
import { buildScheduledAtIso } from "../lib/build-meeting-schedule"
import type {
	MeetingPayload,
	NotarizationType,
	SignerPayload,
	WitnessPayload,
} from "../lib/fixtures"
import { EnpLocationAnchorCard } from "./enp-location-anchor-card"
import { QuicksignNotarizedPdfActions } from "./quicksign-notarized-pdf-actions"
import {
	normalizedWitnessPayloads,
	QuicksignWitnessEditor,
	witnessesFormValid,
} from "./quicksign-witness-editor"

function buildIenRoleSignUrl(
	appointmentId: string,
	documentFileId: string,
	role: "principal" | "witness" | "enp"
): string {
	if (typeof window === "undefined") return ""
	const params = new URLSearchParams({ documentFileId, role })
	return `${window.location.origin}/appointments/${appointmentId}/ien-sign?${params.toString()}`
}

function buildIenPrincipalSignUrl(appointmentId: string, documentFileId: string): string {
	return buildIenRoleSignUrl(appointmentId, documentFileId, "principal")
}

function witnessesFromProject(project: QuicksignProject | undefined): WitnessPayload[] {
	if (!project?.signatories?.length) return []
	return project.signatories
		.filter(s => s.role === "witness")
		.sort((a, b) => a.order - b.order)
		.map(s => {
			const parts = s.name.trim().split(/\s+/)
			const firstName = parts[0] ?? ""
			const lastName = parts.slice(1).join(" ")
			return { email: s.email, firstName, lastName }
		})
}

interface DocumentSignerLink {
	key: string
	role: "principal" | "witness"
	name: string
	signUrl: string
}

type FinalizeResult = Pick<
	{
		appointmentId: string
		documentFileId: string
		signDocumentUrl: string
		clientSignDocumentUrl: string
		enpSignDocumentUrl: string
		witnessSignerStatuses?: Array<{
			email: string
			name: string
			hasSigned: boolean
			signedAt: string | null
			signDocumentUrl?: string
		}>
		signingLinksSent?: boolean
	},
	| "appointmentId"
	| "documentFileId"
	| "clientSignDocumentUrl"
	| "enpSignDocumentUrl"
	| "witnessSignerStatuses"
	| "signingLinksSent"
> & {
	signDocumentUrl: string
}

type QuicksignProjectWithInviteState = QuicksignProject & {
	principalSigningInviteSentAt?: string | null
}

interface IenReviewDocumentCardProps {
	projectId: string
	documentIndex: number
	documentTitle: string
	principal: SignerPayload
	notarizationType: NotarizationType
	meeting: MeetingPayload
	onStatusChange?: () => void
	/** Fires when all document signatures, including the ENP seal, are complete. */
	onDocumentCompleteChange?: (
		projectId: string,
		complete: boolean,
		meta?: { appointmentId: string | null; documentFileId: string | null }
	) => void
}

export function IenReviewDocumentCard({
	projectId,
	documentIndex,
	documentTitle,
	principal,
	notarizationType,
	meeting,
	onStatusChange,
	onDocumentCompleteChange,
}: IenReviewDocumentCardProps) {
	const [finalizeResult, setFinalizeResult] = React.useState<FinalizeResult | null>(null)
	const [enpAnchorReady, setEnpAnchorReady] = React.useState(false)
	const [witnesses, setWitnesses] = React.useState<WitnessPayload[]>([])
	const [witnessesDirty, setWitnessesDirty] = React.useState(false)
	const [witnessesExpanded, setWitnessesExpanded] = React.useState(false)
	const presignedAutoSessionRef = React.useRef(false)

	const projectQ = useQuicksignProjectQuery(projectId)
	const project = projectQ.data as QuicksignProjectWithInviteState | undefined
	const initiateSigning = useInitiateQuicksignSigningMutation()
	const plotting = useQuicksignPlotting(projectId)
	const finalizeMeeting = useFinalizeQuicksignMutation()
	const setWitnessesMutation = useSetQuicksignWitnessesMutation()

	const witnessesAllowed = witnessAttestationApplies(notarizationType)
	const plotDone = Boolean(project?.plotCompletedAt)
	const isPreSigned = project?.signingMode === "pre_signed"
	const appointmentPrepared = Boolean(project?.appointmentId || finalizeResult?.appointmentId)
	const liveSigningLinksSent = Boolean(
		project?.principalSigningInviteSentAt || finalizeResult?.signingLinksSent
	)
	const linksSent = isPreSigned ? appointmentPrepared : liveSigningLinksSent
	const showWitnessEditor = true
	const presignedUsesDoconchainSeal =
		isPreSigned && Boolean(project?.plotCompletedAt && project?.doconchainProjectUuid?.trim())
	const plotReady =
		Boolean(project?.doconchainProjectUuid?.trim()) &&
		(project?.status === "draft" || project?.status === "pending_signatures" || plotDone)
	const savedWitnessCount = witnessesFromProject(project).length

	const principalLabel =
		[principal.firstName, principal.lastName].filter(Boolean).join(" ").trim() || principal.email

	const appointmentId = finalizeResult?.appointmentId ?? project?.appointmentId ?? null
	const documentFileId = finalizeResult?.documentFileId ?? project?.documentFileId ?? null
	const anchorReturnPath = "/ien-session"

	const enpSignCompletion = useIenEnpSignCompletion(appointmentId, documentFileId)
	const appointmentQ = useAppointmentQuery(appointmentId ?? undefined)
	const enbSigningQ = useMeetingEnbSigningStatusQuery(appointmentId ?? undefined, {
		enabled: isPreSigned && Boolean(appointmentId),
	})
	const refetchEnbSigning = enbSigningQ.refetch
	const enbSigningData = enbSigningQ.data as MeetingEnbSigningStatus | undefined

	const meetingSignersQ = useListMeetingDocumentSignersQuery(
		appointmentId ?? undefined,
		documentFileId ?? undefined,
		{
			// Pre-signed: keep polling through ENP seal until the notarized PDF is ready (sync runs on each fetch).
			pollWhileSigning:
				linksSent &&
				(appointmentQ.data?.status === "in_session" || appointmentQ.data?.status === "confirmed") &&
				(isPreSigned ? !Boolean(project?.notarizedPdfReady) : !project?.signingComplete),
		}
	)
	const meetingSigners = meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined

	const onSigningStatusChange = React.useCallback(() => {
		void projectQ.refetch()
		void refetchEnbSigning()
		onStatusChange?.()
	}, [onStatusChange, projectQ, refetchEnbSigning])

	useMeetingSigningUpdatedSync(appointmentId ?? undefined, documentFileId ?? undefined, {
		enabled: linksSent && Boolean(appointmentId && documentFileId),
		onUpdated: onSigningStatusChange,
	})

	React.useEffect(() => {
		if (!appointmentId || !isPreSigned) return undefined
		const unsubscribe = subscribeQlegalEvent("session:enb-signing", event => {
			if (event.appointmentId !== appointmentId) return
			void refetchEnbSigning()
		})
		return unsubscribe
	}, [appointmentId, isPreSigned, refetchEnbSigning])

	const meetingPrincipal = meetingSigners?.signers.find(s => s.role === "principal")
	const meetingNotary = meetingSigners?.signers.find(s => s.role === "notary")

	const sessionStartedAtMs = React.useMemo(() => {
		const raw = appointmentQ.data?.confirmedAt ?? appointmentQ.data?.createdAt
		if (!raw) return null
		const ms = new Date(raw).getTime()
		return Number.isNaN(ms) ? null : ms
	}, [appointmentQ.data?.confirmedAt, appointmentQ.data?.createdAt])
	const enpSignedAtMs = meetingNotary?.signedAt ? new Date(meetingNotary.signedAt).getTime() : null
	const plotCompletedAtMs = React.useMemo(() => {
		const raw = meetingSigners?.plotCompletedAt ?? project?.plotCompletedAt
		if (!raw) return null
		const ms = new Date(raw).getTime()
		return Number.isNaN(ms) ? null : ms
	}, [meetingSigners?.plotCompletedAt, project?.plotCompletedAt])
	const enpSignedDuringSession =
		sessionStartedAtMs !== null &&
		enpSignedAtMs !== null &&
		!Number.isNaN(enpSignedAtMs) &&
		enpSignedAtMs >= sessionStartedAtMs
	const enpSignedAfterPlot =
		plotCompletedAtMs !== null &&
		enpSignedAtMs !== null &&
		!Number.isNaN(enpSignedAtMs) &&
		enpSignedAtMs >= plotCompletedAtMs
	const enpSignedValidForPresignedSeal =
		meetingNotary?.status === "signed" &&
		(plotCompletedAtMs !== null ? enpSignedAfterPlot : enpSignedDuringSession)

	const principalSigned =
		Boolean(project?.signatories?.find(s => s.role === "principal")?.signedAt) ||
		Boolean(meetingPrincipal?.signedAt) ||
		meetingPrincipal?.status === "signed"
	const meetingWitnesses = React.useMemo(
		() => meetingSigners?.signers.filter(s => s.role === "witness") ?? [],
		[meetingSigners?.signers]
	)

	React.useEffect(() => {
		if (witnessesDirty) return
		const fromProject = witnessesFromProject(project)
		if (fromProject.length > 0) {
			setWitnesses(fromProject)
			setWitnessesExpanded(true)
			return
		}
		if (meetingWitnesses.length > 0) {
			setWitnesses(
				meetingWitnesses.map(w => {
					const parts = (w.displayName || "").trim().split(/\s+/).filter(Boolean)
					return {
						email: w.email || "",
						firstName: parts[0] ?? "Witness",
						lastName: parts.slice(1).join(" ") || ".",
					}
				})
			)
			setWitnessesExpanded(true)
			return
		}
		if (!project) return
		setWitnesses([])
	}, [meetingWitnesses, project, witnessesDirty])

	const witnessSignatories = project?.signatories?.filter(s => s.role === "witness") ?? []
	const hasWitnesses =
		meetingWitnesses.length > 0 ||
		witnessSignatories.length > 0 ||
		witnessesFromProject(project).length > 0
	const witnessesSigned = !hasWitnesses
		? true
		: meetingWitnesses.length > 0
			? meetingWitnesses.every(s => s.status === "signed" || Boolean(s.signedAt))
			: witnessSignatories.every(s => Boolean(s.signedAt))
	const enpSigned = isPreSigned
		? enpSignCompletion.localEnpSigned ||
			project?.signingComplete === true ||
			meetingSigners?.completed === true ||
			(presignedUsesDoconchainSeal
				? enpSignedValidForPresignedSeal
				: meetingNotary?.status === "signed" ||
					Boolean(project?.signatories?.find(s => s.role === "notary")?.signedAt))
		: Boolean(project?.signatories?.find(s => s.role === "notary")?.signedAt) ||
			Boolean(meetingNotary?.signedAt) ||
			meetingNotary?.status === "signed"
	const partiesDocumentComplete = principalSigned && witnessesSigned
	/** Live: ENP seals once parties finished this document — ENB is independent. */
	const enpReadyToSign = isPreSigned
		? linksSent && !enpSigned
		: linksSent && partiesDocumentComplete && !enpSigned
	/**
	 * Live (not pre-signed): once the ENP seals, the document is complete — parties already
	 * signed before ENP could open the seal step. Do not wait on ENB for completion.
	 */
	const signingComplete = isPreSigned
		? enpSigned
		: enpSigned ||
			project?.status === "completed" ||
			project?.signingComplete === true ||
			meetingSigners?.completed === true
	const enbSigningStatus = enbSigningData?.status
	const enbSigningActive = enbSigningStatus === "active"
	const enbSigningComplete = enbSigningStatus === "completed"
	/**
	 * Live: witnesses stay editable until the principal finishes signing.
	 * Pre-signed: editable until ENP seals or ENB signing opens (parties then use Messages).
	 */
	const signersLocked = isPreSigned
		? Boolean(enpSigned || enbSigningActive || enbSigningComplete)
		: Boolean(principalSigned || signingComplete || enpSigned)
	const canAccessNotarized = isPreSigned ? enpSigned : signingComplete
	const documentSigningComplete = signingComplete

	const onDocumentCompleteChangeRef = React.useRef(onDocumentCompleteChange)
	onDocumentCompleteChangeRef.current = onDocumentCompleteChange
	const lastReportedCompleteRef = React.useRef<boolean | null>(null)

	React.useEffect(() => {
		if (lastReportedCompleteRef.current === documentSigningComplete) return
		lastReportedCompleteRef.current = documentSigningComplete
		onDocumentCompleteChangeRef.current?.(projectId, documentSigningComplete, {
			appointmentId: appointmentId ?? null,
			documentFileId: documentFileId ?? null,
		})
	}, [appointmentId, documentFileId, documentSigningComplete, projectId])

	React.useEffect(() => {
		if (!enpSignCompletion.localEnpSigned) return
		void projectQ.refetch()
		onStatusChange?.()
	}, [enpSignCompletion.localEnpSigned, onStatusChange, projectQ])

	React.useEffect(() => {
		if (!isPreSigned || !linksSent) return
		if (!enpSignedValidForPresignedSeal && meetingSigners?.completed !== true) return
		void projectQ.refetch()
		onStatusChange?.()
	}, [
		enpSignedValidForPresignedSeal,
		isPreSigned,
		linksSent,
		meetingSigners?.completed,
		onStatusChange,
		projectQ,
	])

	const principalSignUrl = React.useMemo(() => {
		if (appointmentId && documentFileId) {
			return (
				finalizeResult?.clientSignDocumentUrl ??
				buildIenPrincipalSignUrl(appointmentId, documentFileId)
			)
		}
		return finalizeResult?.signDocumentUrl ?? finalizeResult?.clientSignDocumentUrl ?? ""
	}, [appointmentId, documentFileId, finalizeResult])

	const enpSignUrl = React.useMemo(() => {
		if (appointmentId && documentFileId) {
			return (
				finalizeResult?.enpSignDocumentUrl ??
				buildIenRoleSignUrl(appointmentId, documentFileId, "enp")
			)
		}
		return finalizeResult?.enpSignDocumentUrl ?? ""
	}, [appointmentId, documentFileId, finalizeResult])

	const signerLinks = React.useMemo((): DocumentSignerLink[] => {
		if (isPreSigned) return []
		if (!linksSent || !principalSignUrl) return []

		if (!appointmentId || !documentFileId) return []

		const links: DocumentSignerLink[] = [
			{
				key: "principal",
				role: "principal",
				name: principalLabel || principal.email || "Principal",
				signUrl: principalSignUrl,
			},
		]

		if (meetingWitnesses.length > 0) {
			for (const witness of meetingWitnesses) {
				links.push({
					key: `witness-${witness.email || witness.userId}`,
					role: "witness",
					name: witness.displayName || witness.email || "Witness",
					signUrl: buildIenRoleSignUrl(appointmentId, documentFileId, "witness"),
				})
			}
			return links
		}

		const witnessStatuses = finalizeResult?.witnessSignerStatuses
		if (witnessStatuses?.length) {
			for (const witness of witnessStatuses) {
				links.push({
					key: `witness-${witness.email}`,
					role: "witness",
					name: witness.name || witness.email,
					signUrl:
						witness.signDocumentUrl ??
						buildIenRoleSignUrl(appointmentId, documentFileId, "witness"),
				})
			}
			return links
		}

		for (const witness of witnessesFromProject(project)) {
			const name = [witness.firstName, witness.lastName].filter(Boolean).join(" ").trim()
			links.push({
				key: `witness-${witness.email}`,
				role: "witness",
				name: name || witness.email,
				signUrl: buildIenRoleSignUrl(appointmentId, documentFileId, "witness"),
			})
		}

		return links
	}, [
		appointmentId,
		documentFileId,
		finalizeResult,
		isPreSigned,
		linksSent,
		meetingWitnesses,
		principal.email,
		principalLabel,
		principalSignUrl,
		project,
	])

	const prevPrincipalSignedRef = React.useRef(principalSigned)
	React.useEffect(() => {
		if (isPreSigned || !linksSent) return
		if (!principalSigned || prevPrincipalSignedRef.current) {
			prevPrincipalSignedRef.current = principalSigned
			return
		}
		prevPrincipalSignedRef.current = principalSigned
		void projectQ.refetch()
		void meetingSignersQ.refetch()
		const witnessCount = Math.max(
			meetingWitnesses.length,
			witnessesFromProject(project).length,
			finalizeResult?.witnessSignerStatuses?.length ?? 0
		)
		if (witnessCount > 0) {
			toast.success(
				`Principal signed. Witness signing links are ready — QR, copy link, email, and Messages.`
			)
		}
	}, [
		finalizeResult?.witnessSignerStatuses?.length,
		isPreSigned,
		linksSent,
		meetingSignersQ,
		meetingWitnesses.length,
		principalSigned,
		project,
		projectQ,
	])

	const signerSignedAtByEmail = React.useMemo(() => {
		const map = new Map<string, string | null>()
		for (const s of project?.signatories ?? []) {
			map.set(s.email.toLowerCase(), s.signedAt ?? null)
		}
		for (const s of meetingSigners?.signers ?? []) {
			if (s.status !== "signed") continue
			const email = s.email.trim().toLowerCase()
			if (!email) continue
			map.set(email, s.signedAt ?? map.get(email) ?? new Date().toISOString())
		}
		return map
	}, [meetingSigners?.signers, project?.signatories])

	function isSignerLinkSigned(link: DocumentSignerLink): boolean {
		if (link.role === "principal") {
			const email = (principal.email || "").toLowerCase()
			if (email && signerSignedAtByEmail.get(email)) return true
			return meetingPrincipal?.status === "signed" || Boolean(meetingPrincipal?.signedAt)
		}

		const email = link.key.replace(/^witness-/, "").toLowerCase()
		if (email && signerSignedAtByEmail.get(email)) return true
		const meetingSigner =
			meetingSigners?.signers.find(
				s => s.role === "witness" && (s.email.trim().toLowerCase() === email || s.userId === email)
			) ??
			meetingSigners?.signers.find(
				s =>
					s.role === "witness" &&
					(s.displayName || "").trim().toLowerCase() === link.name.trim().toLowerCase()
			)
		return meetingSigner?.status === "signed" || Boolean(meetingSigner?.signedAt)
	}

	async function handleSaveWitnesses() {
		if (!witnessesFormValid(witnesses)) {
			toast.error("Complete every witness field (name and email) or remove the witness row.")
			return
		}

		try {
			await setWitnessesMutation.mutateAsync({
				id: projectId,
				witnesses: normalizedWitnessPayloads(witnesses),
			})
			setWitnessesDirty(false)
			void projectQ.refetch()
			onStatusChange?.()
			if (plotDone) {
				toast.success("Witnesses saved. Re-open the plotter to place witness signature fields.")
			} else {
				toast.success("Witnesses saved for this document.")
			}
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save witnesses for this document."))
		}
	}

	async function handleSendSignLink() {
		if (!plotDone) {
			toast.error(
				isPreSigned
					? "Plot notary fields before creating the session."
					: "Plot signature fields before sending signing links."
			)
			return
		}
		if (witnessesDirty) {
			toast.error("Save witnesses for this document before sending signing links.")
			return
		}
		if (linksSent) {
			return
		}
		if (!isPreSigned && appointmentId && !enpAnchorReady) {
			toast.error("Set the ENP signing location before sending signing links.")
			return
		}

		try {
			const prepareOnly = !isPreSigned && !appointmentId
			const result = (await finalizeMeeting.mutateAsync({
				id: projectId,
				scheduledAt: buildScheduledAtIso(meeting.date, meeting.time),
				title: documentTitle.trim() || undefined,
				notarizationType,
				sessionMode: "in_person",
				notes: meeting.notes.trim() || undefined,
				prepareOnly,
			})) as unknown as FinalizeResult

			setFinalizeResult({
				appointmentId: result.appointmentId,
				documentFileId: result.documentFileId,
				signDocumentUrl: result.signDocumentUrl,
				clientSignDocumentUrl: result.clientSignDocumentUrl,
				enpSignDocumentUrl: result.enpSignDocumentUrl,
				witnessSignerStatuses: result.witnessSignerStatuses ?? [],
				signingLinksSent: result.signingLinksSent,
			})
			void projectQ.refetch()
			onStatusChange?.()
			if (isPreSigned) {
				toast.success(
					`Session created for document ${documentIndex}. You can now sign & seal as ENP.`
				)
			} else if (!result.signingLinksSent) {
				toast.success(
					`Session prepared for document ${documentIndex}. Capture your ENP signing location before sending links.`
				)
			} else {
				const witnessCount = result.witnessSignerStatuses?.length ?? savedWitnessCount
				toast.success(
					witnessCount > 0
						? `Principal signing link sent for document ${documentIndex} (email + Messages). After they sign, witnesses get QR, direct link, email, and Messages.`
						: `Signing link sent for document ${documentIndex} (email + Messages).`
				)
			}
		} catch (e) {
			// This endpoint can partially succeed (e.g. appointment created + links ready) but still throw.
			// If we detect that links are actually ready after a refetch, treat it as success to avoid
			// forcing a second click.
			try {
				const refreshed = await projectQ.refetch()
				const refreshedProject = refreshed.data as QuicksignProjectWithInviteState | undefined
				const appointmentId = refreshedProject?.appointmentId?.trim()
				const documentFileId = refreshedProject?.documentFileId?.trim()
				if (appointmentId && documentFileId) {
					setFinalizeResult({
						appointmentId,
						documentFileId,
						signDocumentUrl: buildIenPrincipalSignUrl(appointmentId, documentFileId),
						clientSignDocumentUrl: buildIenPrincipalSignUrl(appointmentId, documentFileId),
						enpSignDocumentUrl: buildIenRoleSignUrl(appointmentId, documentFileId, "enp"),
						witnessSignerStatuses: [],
						signingLinksSent: Boolean(refreshedProject?.principalSigningInviteSentAt),
					})
					onStatusChange?.()
					toast.success(
						isPreSigned
							? `Session is ready for document ${documentIndex}.`
							: refreshedProject?.principalSigningInviteSentAt
								? `Signing links are ready for document ${documentIndex}.`
								: `Session is ready for document ${documentIndex}. Capture your ENP signing location before sending links.`
					)
					return
				}
			} catch {
				// ignore refetch errors; fall through to toast
			}

			const message = getOrpcMutationErrorMessage(e, "Could not send signing links.")
			const displayMessage =
				(e as { data?: { quicksign?: { code?: string } } })?.data?.quicksign?.code ===
				"SIGNER_NOT_REGISTERED"
					? "The principal email must match a registered client account."
					: message
			toast.error(displayMessage)
		}
	}

	async function handleConfirmPlotDone() {
		if (witnessesDirty) {
			toast.error("Save witnesses before confirming plotting.")
			return false
		}
		const ok = await plotting.handleConfirmPlotDone()
		if (ok) onStatusChange?.()
		return ok
	}

	async function handlePlotClick() {
		if (witnessesDirty) {
			toast.error("Save witnesses for this document before plotting.")
			return
		}

		const pendingTab = openDoconchainPendingTab()
		if (!pendingTab) {
			toast.error(
				"Could not open plotting. Allow pop-ups for this site, then try Plot Signature Fields again."
			)
			return
		}

		if (appointmentId && documentFileId) {
			clearEnpSignPending(appointmentId, documentFileId)
			enpSignCompletion.setSignConfirmOpen(false)
		}
		if (!project?.doconchainProjectUuid?.trim()) {
			try {
				await initiateSigning.mutateAsync(projectId)
				await projectQ.refetch()
			} catch (e) {
				closeDoconchainTab(pendingTab)
				toast.error(
					getOrpcMutationErrorMessage(
						e,
						"Could not prepare the signing project for this document. Use Initiate Signing Process first."
					)
				)
				return
			}
		}
		await plotting.handlePlotClick(pendingTab)
	}

	function openPresignedEnpSign() {
		if (!enpSignUrl.trim()) {
			toast.error("Signing link is not ready yet. Try again in a moment.")
			return
		}
		enpSignCompletion.openEnpSigningTab(enpSignUrl)
	}

	const sendLoading =
		finalizeMeeting.isPending || setWitnessesMutation.isPending || initiateSigning.isPending

	React.useEffect(() => {
		// Pre-signed: after plotting completes, immediately create the session so the ENP can sign & seal.
		// This avoids an extra click ("Create session") and matches the intended presigned flow.
		if (!isPreSigned) {
			presignedAutoSessionRef.current = false
			return
		}
		if (!plotDone || linksSent || sendLoading) return
		if (presignedAutoSessionRef.current) return

		presignedAutoSessionRef.current = true
		void handleSendSignLink()
		// eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: we only auto-trigger on state edge
	}, [isPreSigned, plotDone, linksSent, sendLoading])

	return (
		<>
			{!isPreSigned && appointmentId && !linksSent ? (
				<EnpLocationAnchorCard
					appointmentId={appointmentId}
					returnPath={anchorReturnPath}
					enabled
					onReady={setEnpAnchorReady}
					className="mb-3"
				/>
			) : null}
			<div
				className={cn(
					"space-y-3 rounded-lg border p-3",
					signingComplete
						? "border-emerald-500/40 bg-emerald-500/10"
						: linksSent
							? "border-emerald-500/30 bg-emerald-500/5"
							: null
				)}
			>
				<div className="flex flex-wrap items-start justify-between gap-2">
					<div className="min-w-0 space-y-1">
						<p className="text-sm leading-snug font-medium">
							Document {documentIndex}
							<span className="text-muted-foreground font-normal"> · </span>
							{documentTitle}
						</p>
						<p className="text-muted-foreground text-[11px] leading-snug">
							Principal: {principalLabel || "—"}
							{principal.email ? ` (${principal.email})` : null}
						</p>
					</div>
					<div className="flex flex-wrap gap-1.5">
						{savedWitnessCount > 0 ? (
							<Badge variant="outline" className="text-[10px] font-normal">
								{savedWitnessCount} witness{savedWitnessCount === 1 ? "" : "es"}
							</Badge>
						) : null}
						{plotDone && !signingComplete ? (
							<Badge variant="secondary" className="text-[10px] font-normal">
								Plotted
							</Badge>
						) : null}
						{linksSent && !enpSigned ? (
							<Badge className="gap-1 text-[10px] font-normal">
								<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" strokeWidth={2} />
								{isPreSigned ? "Session ready" : "Links sent"}
							</Badge>
						) : null}
						{signingComplete ? (
							<Badge className="gap-1 bg-emerald-600 text-[10px] font-normal text-white hover:bg-emerald-600">
								<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" strokeWidth={2} />
								Notarized
							</Badge>
						) : enpSigned ? (
							<Badge className="gap-1 text-[10px] font-normal">
								<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" strokeWidth={2} />
								ENP signed
							</Badge>
						) : null}
					</div>
				</div>

				{showWitnessEditor ? (
					<div
						id={tourAnchors.ienAddWitnesses}
						className="space-y-2 rounded-md border border-dashed p-2.5"
					>
						<div className="flex items-center justify-between gap-2">
							<p className="text-xs font-medium">Signers for this document</p>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								className="h-7 text-[11px]"
								disabled={signersLocked}
								onClick={() => setWitnessesExpanded(open => !open)}
							>
								{witnessesExpanded ? "Hide" : "Add witnesses"}
							</Button>
						</div>

						{witnessesExpanded ? (
							<>
								<QuicksignWitnessEditor
									witnesses={witnesses}
									disabled={signersLocked || setWitnessesMutation.isPending}
									compact
									onChange={next => {
										setWitnesses(next)
										setWitnessesDirty(true)
									}}
								/>
								<Button
									type="button"
									size="sm"
									variant="outline"
									className="w-full sm:w-auto"
									disabled={
										signersLocked ||
										setWitnessesMutation.isPending ||
										!witnessesFormValid(witnesses)
									}
									onClick={() => void handleSaveWitnesses()}
								>
									{setWitnessesMutation.isPending && <Spinner className="mr-2" />}
									Save witnesses
								</Button>
								{witnessesDirty ? (
									<p className="text-muted-foreground text-[11px] leading-snug">
										{isPreSigned
											? "Save witnesses before sealing so they receive the ENB signing link in Messages."
											: "Save witnesses before plotting so their fields appear in the signature plotter."}
									</p>
								) : null}
							</>
						) : (
							<p className="text-muted-foreground text-[11px] leading-snug">
								{savedWitnessCount > 0
									? `${savedWitnessCount} witness${savedWitnessCount === 1 ? "" : "es"} saved for this document.`
									: meetingWitnesses.length > 0
										? `${meetingWitnesses.length} witness${meetingWitnesses.length === 1 ? "" : "es"} on this session (shown under Signing links). Save them here if you need to edit the list.`
										: witnessesAllowed
											? isPreSigned
												? "No witnesses yet. Add them here before you seal if this document requires witness ENB attestation."
												: "No witnesses yet. Add them here if this document requires witness attestation."
											: isPreSigned
												? "Witnesses are optional. Add them here before you seal if the instrument requires witness ENB attestation."
												: "Witnesses are optional for this notarial act. Add them here if the instrument requires witness signatures."}
							</p>
						)}
					</div>
				) : null}

				<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
					{!(isPreSigned && enpSigned) ? (
						<Button
							type="button"
							size="sm"
							variant={plotDone ? "outline" : "default"}
							className="sm:flex-1"
							disabled={!plotReady || plotting.isPlottingPending || sendLoading || witnessesDirty}
							onClick={() => void handlePlotClick()}
						>
							{plotting.isPlottingPending && <Spinner className="mr-2" />}
							{plotDone ? "Re-open plotter" : "Plot signature"}
						</Button>
					) : null}

					{isPreSigned ? (
						enpSigned ? (
							<Button type="button" size="sm" variant="outline" className="sm:flex-1" disabled>
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									className="mr-1.5 size-3.5"
									strokeWidth={2}
								/>
								ENP signed
							</Button>
						) : linksSent && enpSignUrl && enpReadyToSign ? (
							<Button
								type="button"
								size="sm"
								variant="default"
								className="sm:flex-1"
								onClick={openPresignedEnpSign}
							>
								Sign &amp; seal (ENP)
							</Button>
						) : (
							<Button
								type="button"
								size="sm"
								variant="default"
								className="sm:flex-1"
								disabled={!plotDone || sendLoading || witnessesDirty}
								onClick={() => void handleSendSignLink()}
							>
								{sendLoading && <Spinner className="mr-2" />}
								{sendLoading ? "Creating signing link…" : "Create signing link"}
							</Button>
						)
					) : (
						<Button
							type="button"
							size="sm"
							variant="default"
							className="sm:flex-1"
							disabled={
								!plotDone ||
								linksSent ||
								sendLoading ||
								witnessesDirty ||
								(appointmentPrepared && !enpAnchorReady)
							}
							onClick={() => void handleSendSignLink()}
						>
							{sendLoading && <Spinner className="mr-2" />}
							{linksSent
								? "Links sent"
								: appointmentPrepared
									? "Send sign links"
									: "Prepare signing session"}
						</Button>
					)}
				</div>

				{!isPreSigned && linksSent && signerLinks.length > 0 ? (
					<div className="space-y-2.5 border-t pt-3">
						<p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
							Signing links for this document
						</p>
						{signerLinks.map(link => (
							<div key={link.key} className="space-y-1.5">
								{(() => {
									const signed = isSignerLinkSigned(link)
									const isWitness = link.role === "witness"
									const waitingOnPrincipal = isWitness && !principalSigned && !signed
									const showWitnessHandoff = isWitness && principalSigned && !signed

									if (signed) {
										return (
											<div className="flex items-center justify-between gap-2 rounded-md border p-2.5">
												<p className="text-xs font-medium">
													{link.role === "principal" ? "Principal" : "Witness"}: {link.name}
												</p>
												<Badge className="gap-1 text-[10px] font-normal">
													<HugeiconsIcon
														icon={CheckmarkCircle02Icon}
														className="size-3"
														strokeWidth={2}
													/>
													Signed
												</Badge>
											</div>
										)
									}

									if (waitingOnPrincipal) {
										return (
											<div className="rounded-md border border-dashed p-2.5">
												<p className="text-xs font-medium">Witness: {link.name}</p>
												<p className="text-muted-foreground mt-1 text-[11px] leading-snug">
													QR code, direct link, email, and Messages invite unlock after the
													principal finishes signing.
												</p>
											</div>
										)
									}

									if (isWitness && !showWitnessHandoff) {
										return null
									}

									return (
										<>
											<p className="text-xs font-medium">
												{link.role === "principal" ? "Principal" : "Witness"}: {link.name}
											</p>
											<EnbPrincipalHandoffPanel
												signUrl={link.signUrl}
												principalLabel={link.name}
												qrLabel={`QR code for ${link.name} to sign the document`}
												showOpenButton={false}
											/>
										</>
									)
								})()}
							</div>
						))}
						{enpSigned ? (
							<div className="flex items-center justify-between gap-2 rounded-md border p-2.5">
								<p className="text-xs font-medium">ENP (notary): You</p>
								<Badge className="gap-1 text-[10px] font-normal">
									<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" strokeWidth={2} />
									Signed
								</Badge>
							</div>
						) : enpReadyToSign && enpSignUrl ? (
							<div className="space-y-1.5">
								<p className="text-xs font-medium">ENP (notary)</p>
								<div className="flex flex-col gap-2 sm:flex-row">
									<Button
										type="button"
										size="sm"
										className="sm:flex-1"
										onClick={() => {
											window.open(enpSignUrl, "_blank", "noopener,noreferrer")
										}}
									>
										Sign as notary (ENP)
									</Button>
									<Button
										type="button"
										size="sm"
										variant="outline"
										className="sm:w-auto"
										onClick={() => {
											navigator.clipboard
												.writeText(enpSignUrl)
												.then(() => toast.success("ENP signing link copied."))
												.catch(() => toast.error("Could not copy the ENP signing link."))
										}}
									>
										Copy link
									</Button>
								</div>
								<p className="text-muted-foreground text-[11px] leading-snug">
									Everyone assigned to this document has signed. Apply your notary seal and
									certificate.
								</p>
							</div>
						) : linksSent && principalSigned && hasWitnesses && !witnessesSigned ? (
							<p className="text-muted-foreground text-[11px] leading-snug">
								Share the witness QR / link below (or from email &amp; Messages). Sign as notary
								unlocks after witnesses finish this document.
							</p>
						) : linksSent && principalSigned && !partiesDocumentComplete ? (
							<p className="text-muted-foreground text-[11px] leading-snug">
								Waiting for all assigned parties to finish signing this document before you can seal
								as ENP.
							</p>
						) : linksSent && partiesDocumentComplete && !enpSigned ? (
							<p className="text-muted-foreground text-[11px] leading-snug">
								Document signing is done. Open Sign as notary (ENP) above. Notarial book (ENB)
								confirmations can continue separately below.
							</p>
						) : linksSent ? (
							<p className="text-muted-foreground text-[11px] leading-snug">
								ENP signing unlocks after the principal
								{hasWitnesses ? " and all witnesses" : ""} finish signing this document.
							</p>
						) : null}
						{!signingComplete ? (
							<p className="text-muted-foreground text-[11px] leading-snug">
								Order: parties sign their assigned documents → you seal as ENP. Notarial book (ENB)
								confirmations run separately (any order once a party finished their documents).
								Witness document links unlock after the principal finishes every document.
							</p>
						) : null}
					</div>
				) : null}

				{isPreSigned && linksSent && enpSigned ? (
					<div className="flex items-center justify-between gap-2 border-t pt-3">
						<p className="text-xs font-medium">ENP (notary): You</p>
						<Badge className="gap-1 text-[10px] font-normal">
							<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" strokeWidth={2} />
							Signed
						</Badge>
					</div>
				) : null}

				{isPreSigned && enbSigningActive && !enbSigningComplete ? (
					<div
						className="flex items-start gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/5 px-2.5 py-2"
						role="status"
					>
						<HugeiconsIcon
							icon={Message01FreeIcons}
							className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-500"
							strokeWidth={2}
							aria-hidden
						/>
						<div className="min-w-0">
							<p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
								ENB signing sent
							</p>
							<p className="text-muted-foreground text-[11px] leading-snug">
								The signing link is available in Messages for the principal
								{hasWitnesses ? " and witnesses" : ""}.
							</p>
						</div>
					</div>
				) : null}

				{canAccessNotarized && appointmentId && documentFileId ? (
					<div className="space-y-2 border-t border-green-500/20 pt-3">
						<QuicksignNotarizedPdfActions
							quicksignProjectId={projectId}
							appointmentId={appointmentId}
							documentFileId={documentFileId}
							documentTitle={documentTitle}
							registrySynced={project?.registrySynced ?? false}
							registryActId={project?.registryActId ?? null}
							canAccessNotarized
							isPreSigned={isPreSigned && !presignedUsesDoconchainSeal}
							documentPassword={project?.documentPassword ?? null}
						/>
					</div>
				) : null}
			</div>

			<SignConfirmDialog
				open={enpSignCompletion.signConfirmOpen}
				onOpenChange={enpSignCompletion.setSignConfirmOpen}
				documentName={documentTitle}
				isConfirming={enpSignCompletion.isConfirmingSign}
				onConfirm={() => void enpSignCompletion.handleConfirmSignDone()}
			/>

			<PlotConfirmDialog
				open={Boolean(plotting.plotConfirmOpen)}
				onOpenChange={open => {
					if (!open) plotting.setPlotConfirmOpen(false)
				}}
				documentName={documentTitle}
				isConfirming={plotting.isConfirmingPlot}
				onConfirm={() => void handleConfirmPlotDone()}
			/>
		</>
	)
}
