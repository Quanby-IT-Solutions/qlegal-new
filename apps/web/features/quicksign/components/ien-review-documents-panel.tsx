"use client"

import * as React from "react"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	normalizeSessionSignerRoles,
	normalizeSessionSignerRolesForSigningMode,
	type DocumentReviewRequestFile,
	type DocumentSigningPartyDetail,
	type MeetingEnbSigningStatus,
	type SessionSignerRole,
	type SessionSignerSlot,
	type SigningMode,
} from "@repo/contracts"

import { Spinner } from "@/core/components/ui/spinner"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { useMeetingEnbSigningStatusQuery } from "@/features/appointments/api/meeting.hooks"
import { useDocumentReviewRequestQuery } from "@/features/document-review/api/document-review.hooks"
import { useQuicksignProjectsQuery } from "@/features/quicksign/api/quicksign.hooks"

import type { MeetingPayload, NotarizationType, SignerPayload } from "../lib/fixtures"
import {
	aggregateIenSessionHeadlinePhase,
	type IenSessionHeadlinePhase,
} from "../lib/ien-document-party-signing-status"
import { IenReviewDocumentCard } from "./ien-review-document-card"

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
	onPlotterOpenChange?: (open: boolean) => void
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

export function IenReviewDocumentsPanel({
	reviewRequestId,
	principal,
	defaultNotarizationType,
	meeting,
	isPreSignedReview = false,
	onAllLinksSentChange,
	onAppointmentIdsChange,
	onHeadlinePhaseChange,
	onPlotterOpenChange,
}: IenReviewDocumentsPanelProps) {
	const reviewQ = useDocumentReviewRequestQuery(reviewRequestId)
	const [completedProjectIds, setCompletedProjectIds] = React.useState<Set<string>>(() => new Set())
	const [phaseByProject, setPhaseByProject] = React.useState<
		Record<string, IenSessionHeadlinePhase>
	>({})
	const [enbStatusByAppointment, setEnbStatusByAppointment] = React.useState<
		Record<string, MeetingEnbSigningStatus["status"] | undefined>
	>({})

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
	 * Live IEN: ENP seal on every document finishes notarization (ENB is automatic / separate).
	 * Pre-signed IEN: also wait until ENB signing is finished.
	 */
	const notarizationComplete = isPreSignedReview
		? allDocumentsSealed && allEnbComplete
		: allDocumentsSealed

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
				<EnbAppointmentStatusProbe
					key={appointmentId}
					appointmentId={appointmentId}
					onStatus={handleEnbStatus}
				/>
			))}

			{notarizationComplete ? (
				<div
					className="flex items-start gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5"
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
								? "All documents are sealed and ENB signing is finished. You can download the sealed PDFs or press Done."
								: "You sealed every document as ENP. Notarization is finished — download the sealed PDFs below or return to Appointments."}
						</p>
					</div>
				</div>
			) : allDocumentsSealed && isPreSignedReview && !allEnbComplete ? (
				<div
					className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5"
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

			<div className="max-h-[min(75vh,900px)] overflow-auto pr-1">
				<div
					className={
						rows.length > 1
							? "grid gap-4 md:grid-cols-2"
							: // Match one column of the 2-col layout so a lone card doesn't stretch full width
								"w-full max-w-xl"
					}
				>
					{rows.map(row => (
						<IenReviewDocumentCard
							key={row.projectId}
							projectId={row.projectId}
							documentIndex={row.documentIndex}
							documentTitle={row.documentTitle}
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
							onPlotterOpenChange={onPlotterOpenChange}
						/>
					))}
				</div>
			</div>
		</div>
	)
}
