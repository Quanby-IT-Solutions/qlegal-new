"use client"

import * as React from "react"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	normalizeSessionSignerRoles,
	normalizeSessionSignerRolesForSigningMode,
	type Appointment,
	type DocumentReviewRequestFile,
	type DocumentSigningPartyDetail,
	type MeetingEnbSigningStatus,
	type SessionSignerRole,
	type SessionSignerSlot,
	type SigningMode,
} from "@repo/contracts"

import { Spinner } from "@/core/components/ui/spinner"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { useMeetingEnbSigningStatusQuery } from "@/features/appointments/api/meeting.hooks"
import { useDocumentReviewRequestQuery } from "@/features/document-review/api/document-review.hooks"
import { useQuicksignProjectsQuery } from "@/features/quicksign/api/quicksign.hooks"

import type { MeetingPayload, NotarizationType, SignerPayload } from "../lib/fixtures"
import {
	aggregateIenSessionHeadlinePhase,
	type IenSessionHeadlinePhase,
} from "../lib/ien-document-party-signing-status"
import { IenReviewDocumentCard } from "./ien-review-document-card"
import type { IenMobileSheetDocument } from "./mobile/ien-parties-mobile"
import { IenSessionCompletedMobileCard } from "./mobile/ien-session-mobile"

interface ReviewDocumentRow {
	projectId: string
	documentIndex: number
	documentTitle: string
	notarizationType: NotarizationType
	sessionSignerRoles: SessionSignerRole[]
	sessionSignerSlots: SessionSignerSlot[]
	expectedSessionSignerCount: number
	reviewParties: DocumentSigningPartyDetail[]
	signingMode: SigningMode | null
}

interface IenReviewDocumentsPanelProps {
	reviewRequestId: string
	principal: SignerPayload
	defaultNotarizationType: NotarizationType
	meeting: MeetingPayload
	isPreSignedReview?: boolean
	onAllLinksSentChange?: (allSent: boolean) => void
	onAppointmentIdsChange?: (appointmentIds: string[]) => void
	onHeadlinePhaseChange?: (phase: IenSessionHeadlinePhase) => void
	/** True after ENP Done published every appointment (status ended). */
	onNotarialBookPublishedChange?: (published: boolean) => void
	/** True once every document is done and Done / Finish session can publish. */
	onNotarizationCompleteChange?: (complete: boolean) => void
	onPlotterOpenChange?: (open: boolean) => void
	/**
	 * Mobile: the session Finish session footer. With one document it docks inside that
	 * document's notarized sheet (`onMobileFinishFooterClaimedChange(true)`); otherwise the
	 * caller keeps rendering it as the fixed footer.
	 */
	mobileFinishFooter?: React.ReactNode
	onMobileFinishFooterClaimedChange?: (claimed: boolean) => void
}

function resolveDocumentTitle(
	file: DocumentReviewRequestFile,
	index: number,
	total: number
): string {
	const name = file.displayName?.trim()
	if (name) return name
	return total > 1 ? `Document ${index}` : "Document"
}

/** Tracks one appointment’s ENB status for the page-level completion banner. */
function EnbAppointmentStatusProbe({
	appointmentId,
	onStatus,
}: {
	appointmentId: string
	onStatus: (appointmentId: string, status: MeetingEnbSigningStatus["status"] | undefined) => void
}) {
	const enbQ = useMeetingEnbSigningStatusQuery(appointmentId, {
		refetchInterval: query => {
			const data = query.state.data as MeetingEnbSigningStatus | undefined
			if (data?.status === "completed") return false
			if (data?.status === "active") return 5_000
			return 8_000
		},
	})
	const refetch = enbQ.refetch

	React.useEffect(() => {
		onStatus(appointmentId, (enbQ.data as MeetingEnbSigningStatus | undefined)?.status)
	}, [appointmentId, enbQ.data, onStatus])

	React.useEffect(() => {
		const unsubscribe = subscribeQlegalEvent("session:enb-signing", event => {
			if (event.appointmentId !== appointmentId) return
			void refetch()
		})
		return unsubscribe
	}, [appointmentId, refetch])

	return null
}

/** Tracks whether Done already ended this appointment (publish to notarial book). */
function AppointmentEndedProbe({
	appointmentId,
	onEnded,
}: {
	appointmentId: string
	onEnded: (appointmentId: string, ended: boolean) => void
}) {
	const appointmentQ = useAppointmentQuery(appointmentId)
	const ended = (appointmentQ.data as Appointment | undefined)?.status === "ended"

	React.useEffect(() => {
		onEnded(appointmentId, ended)
	}, [appointmentId, ended, onEnded])

	return null
}

export function IenReviewDocumentsPanel({
	reviewRequestId,
	principal,
	defaultNotarizationType,
	meeting,
	isPreSignedReview = false,
	onAllLinksSentChange,
	onAppointmentIdsChange,
	onHeadlinePhaseChange,
	onNotarialBookPublishedChange,
	onNotarizationCompleteChange,
	mobileFinishFooter,
	onMobileFinishFooterClaimedChange,
}: IenReviewDocumentsPanelProps) {
	const isMobile = useIsMobile()
	const reviewQ = useDocumentReviewRequestQuery(reviewRequestId)
	const [completedProjectIds, setCompletedProjectIds] = React.useState<Set<string>>(() => new Set())
	const [phaseByProject, setPhaseByProject] = React.useState<
		Record<string, IenSessionHeadlinePhase>
	>({})
	const [enbStatusByAppointment, setEnbStatusByAppointment] = React.useState<
		Record<string, MeetingEnbSigningStatus["status"] | undefined>
	>({})
	const [endedByAppointment, setEndedByAppointment] = React.useState<Record<string, boolean>>({})

	const rows = React.useMemo((): ReviewDocumentRow[] => {
		const review = reviewQ.data
		if (!review?.files?.length) return []

		const sorted = [...review.files].sort((a, b) => a.sortOrder - b.sortOrder)
		const total = sorted.length

		return sorted
			.map((file, index) => {
				const projectId = file.quicksignProjectId?.trim()
				if (!projectId) return null
				const expectedSessionSignerCount =
					file.expectedSessionSignerCount ?? review.expectedSessionSignerCount ?? 2
				const signingMode = (file.clientSigningDetails?.mode ??
					file.signingMode ??
					review.signingMode ??
					null) as SigningMode | null
				const sessionSignerRoles =
					signingMode === "pre_signed"
						? normalizeSessionSignerRolesForSigningMode(
								file.sessionSignerRoles ?? review.sessionSignerRoles,
								"pre_signed"
							)
						: normalizeSessionSignerRoles(
								file.sessionSignerRoles ?? review.sessionSignerRoles,
								expectedSessionSignerCount
							)
				const reviewParties = (file.clientSigningDetails?.parties ??
					[]) as DocumentSigningPartyDetail[]
				const sessionSignerSlots = (
					file.sessionSignerSlots?.length
						? file.sessionSignerSlots
						: review.sessionSignerSlots?.length
							? review.sessionSignerSlots
							: []
				) as SessionSignerSlot[]
				return {
					projectId,
					documentIndex: index + 1,
					documentTitle: resolveDocumentTitle(file, index + 1, total),
					notarizationType: (file.notarizationType ??
						review.notarizationType ??
						defaultNotarizationType) as NotarizationType,
					sessionSignerRoles,
					sessionSignerSlots,
					expectedSessionSignerCount,
					reviewParties,
					signingMode,
				}
			})
			.filter((row): row is ReviewDocumentRow => row !== null)
	}, [defaultNotarizationType, reviewQ.data])

	const projectsQ = useQuicksignProjectsQuery({ enabled: rows.length > 0 })
	const projectById = React.useMemo(() => {
		const map = new Map<
			string,
			{
				appointmentId: string | null
				documentFileId: string | null
			}
		>()
		const projects = (projectsQ.data ?? []) as Array<{
			id: string
			appointmentId: string | null
			documentFileId: string | null
		}>
		for (const project of projects) {
			map.set(project.id, project)
		}
		return map
	}, [projectsQ.data])

	const allLinksSent = React.useMemo(() => {
		if (!rows.length) return false
		return rows.every(row => Boolean(projectById.get(row.projectId)?.appointmentId))
	}, [projectById, rows])

	const allDocumentsSealed =
		rows.length > 0 && rows.every(row => completedProjectIds.has(row.projectId))

	const appointmentIds = React.useMemo(() => {
		const ids = new Set<string>()
		for (const row of rows) {
			const appointmentId = projectById.get(row.projectId)?.appointmentId?.trim()
			if (appointmentId) ids.add(appointmentId)
		}
		return [...ids]
	}, [projectById, rows])

	const allEnbComplete =
		appointmentIds.length > 0 &&
		appointmentIds.every(id => enbStatusByAppointment[id] === "completed")

	/**
	 * Session-local "ready for Done": every document sealed (live), or sealed + ENB done
	 * (pre-signed). Review-list `notarizationComplete` still waits until appointments end.
	 */
	const notarizationComplete = isPreSignedReview
		? allDocumentsSealed && allEnbComplete
		: allDocumentsSealed

	const notarialBookPublished =
		appointmentIds.length > 0 && appointmentIds.every(id => endedByAppointment[id] === true)

	const headlinePhase = React.useMemo(() => {
		const phases = rows.map(row => phaseByProject[row.projectId] ?? "plotting")
		return aggregateIenSessionHeadlinePhase(phases, notarizationComplete)
	}, [notarizationComplete, phaseByProject, rows])

	const handleSessionPhaseChange = React.useCallback(
		(projectId: string, phase: IenSessionHeadlinePhase) => {
			setPhaseByProject(current => {
				if (current[projectId] === phase) return current
				return { ...current, [projectId]: phase }
			})
		},
		[]
	)

	React.useEffect(() => {
		onHeadlinePhaseChange?.(headlinePhase)
	}, [headlinePhase, onHeadlinePhaseChange])

	React.useEffect(() => {
		onAllLinksSentChange?.(allLinksSent)
	}, [allLinksSent, onAllLinksSentChange])

	React.useEffect(() => {
		onNotarialBookPublishedChange?.(notarialBookPublished)
	}, [notarialBookPublished, onNotarialBookPublishedChange])

	React.useEffect(() => {
		onNotarizationCompleteChange?.(notarizationComplete)
	}, [notarizationComplete, onNotarizationCompleteChange])

	/** Mobile: one session-level Finish session replaces every card footer once all is done. */
	const sessionFinishActive = isMobile && notarizationComplete && !notarialBookPublished
	/** One document: Finish session docks inside its notarized sheet instead of its own bar. */
	const finishFooterInSheet =
		sessionFinishActive && rows.length === 1 && Boolean(mobileFinishFooter)
	React.useEffect(() => {
		onMobileFinishFooterClaimedChange?.(finishFooterInSheet)
	}, [finishFooterInSheet, onMobileFinishFooterClaimedChange])
	React.useEffect(
		() => () => onMobileFinishFooterClaimedChange?.(false),
		[onMobileFinishFooterClaimedChange]
	)
	const mobileCompleted = isMobile && notarialBookPublished
	const principalName =
		[principal.firstName, principal.lastName].filter(Boolean).join(" ").trim() || principal.email

	const mobileDocuments = React.useMemo<IenMobileSheetDocument[]>(
		() =>
			rows.map(row => ({
				key: row.projectId,
				title: row.documentTitle,
				documentFileId: projectById.get(row.projectId)?.documentFileId ?? null,
			})),
		[projectById, rows]
	)

	const appointmentIdsKey = appointmentIds.join(",")
	React.useEffect(() => {
		onAppointmentIdsChange?.(appointmentIdsKey ? appointmentIdsKey.split(",") : [])
	}, [appointmentIdsKey, onAppointmentIdsChange])

	function handleStatusChange() {
		void reviewQ.refetch()
		void projectsQ.refetch()
	}

	function handleDocumentCompleteChange(projectId: string, complete: boolean) {
		setCompletedProjectIds(current => {
			const next = new Set(current)
			if (complete) next.add(projectId)
			else next.delete(projectId)
			return next
		})
	}

	const handleEnbStatus = React.useCallback(
		(appointmentId: string, status: MeetingEnbSigningStatus["status"] | undefined) => {
			setEnbStatusByAppointment(current => {
				if (current[appointmentId] === status) return current
				return { ...current, [appointmentId]: status }
			})
		},
		[]
	)

	const handleAppointmentEnded = React.useCallback((appointmentId: string, ended: boolean) => {
		setEndedByAppointment(current => {
			if (current[appointmentId] === ended) return current
			return { ...current, [appointmentId]: ended }
		})
	}, [])

	if (reviewQ.isLoading || (rows.length > 0 && projectsQ.isLoading)) {
		return (
			<div className="text-muted-foreground flex items-center gap-2 text-xs">
				<Spinner className="size-4" />
				Loading IEN document status…
			</div>
		)
	}

	if (reviewQ.isError) {
		return (
			<p className="text-destructive text-xs" role="alert">
				Could not load documents for this review.
			</p>
		)
	}

	if (!rows.length) {
		return (
			<p className="text-muted-foreground text-xs leading-relaxed">
				No signing projects found yet. Use Initiate Signing Process above first.
			</p>
		)
	}

	return (
		<div className="space-y-3">
			{appointmentIds.map(appointmentId => (
				<React.Fragment key={appointmentId}>
					<EnbAppointmentStatusProbe appointmentId={appointmentId} onStatus={handleEnbStatus} />
					<AppointmentEndedProbe
						appointmentId={appointmentId}
						onEnded={handleAppointmentEnded}
					/>
				</React.Fragment>
			))}

			{mobileCompleted ? (
				<IenSessionCompletedMobileCard principalName={principalName} />
			) : notarialBookPublished ? (
				<div
					className="flex items-start gap-2.5 rounded-2xl bg-emerald-500/10 px-4 py-3"
					role="status"
				>
					<HugeiconsIcon
						icon={CheckmarkCircle02Icon}
						className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-500"
						strokeWidth={2}
						aria-hidden
					/>
					<div className="min-w-0">
						<p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
							Completed — synced to notarial book
						</p>
						<p className="text-muted-foreground text-xs leading-snug">
							Entries are in your electronic notarial book. Download the sealed PDFs below or
							return to Appointments.
						</p>
					</div>
				</div>
			) : notarizationComplete ? (
				<div
					className="flex items-start gap-2.5 rounded-2xl bg-emerald-500/10 px-4 py-3"
					role="status"
				>
					<HugeiconsIcon
						icon={CheckmarkCircle02Icon}
						className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-500"
						strokeWidth={2}
						aria-hidden
					/>
					<div className="min-w-0">
						<p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
							{isPreSignedReview
								? "IEN pre-signed notarization complete"
								: "IEN notarization complete"}
						</p>
						<p className="text-muted-foreground text-xs leading-snug">
							{isPreSignedReview
								? `All documents are sealed and ENB signing is finished. Press ${isMobile ? "Finish session" : "Done"} to publish the entries to your notarial book.`
								: `You sealed every document as ENP. Press ${isMobile ? "Finish session" : "Done"} to publish the entries to your notarial book.`}
						</p>
					</div>
				</div>
			) : allDocumentsSealed && isPreSignedReview && !allEnbComplete ? (
				<div
					className="flex items-start gap-2.5 rounded-2xl bg-amber-500/10 px-4 py-3"
					role="status"
				>
					<div className="min-w-0">
						<p className="text-sm font-medium text-amber-800 dark:text-amber-400">
							Documents sealed — finish ENB signing
						</p>
						<p className="text-muted-foreground text-xs leading-snug">
							All documents are sealed. Complete notarial book (ENB) signing to finish this
							pre-signed IEN session.
						</p>
					</div>
				</div>
			) : null}

			<div className="grid w-full grid-cols-1 gap-8">
				{rows.map(row => (
					<IenReviewDocumentCard
						key={row.projectId}
						projectId={row.projectId}
						documentIndex={row.documentIndex}
						documentTitle={row.documentTitle}
						edstReviewRequestId={row.documentIndex === 1 ? reviewRequestId : null}
						principal={principal}
						sessionSignerRoles={row.sessionSignerRoles}
						sessionSignerSlots={row.sessionSignerSlots}
						reviewParties={row.reviewParties}
						signingMode={row.signingMode}
						reviewSessionMode={reviewQ.data?.sessionMode}
						notarizationType={row.notarizationType}
						meeting={meeting}
						onStatusChange={handleStatusChange}
						onDocumentCompleteChange={handleDocumentCompleteChange}
						onSessionPhaseChange={handleSessionPhaseChange}
						mobileFooterPlacement={rows.length > 1 ? "inline" : "fixed"}
						mobileDocuments={mobileDocuments}
						hideMobileFooter={sessionFinishActive}
						mobileSheetFooter={finishFooterInSheet ? mobileFinishFooter : undefined}
						mobileCompleted={mobileCompleted}
					/>
				))}
			</div>
		</div>
	)
}
