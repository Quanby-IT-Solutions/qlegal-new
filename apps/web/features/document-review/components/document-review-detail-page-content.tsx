"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { DocumentReviewRequest, UserProfile } from "@repo/contracts"
import { nonEnpSessionSignerSlots, sessionUsesVideoMeeting } from "@repo/contracts"

import { EmptyState, ErrorState, LoadingState } from "@/core/components/shared-states"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import {
	useCancelDocumentReviewRequestMutation,
	useClaimDocumentReviewRequestMutation,
	useDocumentReviewRequestQuery,
} from "../api/document-review.hooks"
import {
	formatBytes,
	formatSlotIso,
	REVIEW_STATUS_VARIANT,
	reviewStatusLabel,
	sessionModeLabel,
} from "../lib/constants"
import { prepareReviewQuicksignSession } from "../lib/launch-review-quicksign"
import {
	formatSignerScheduleLabel,
	isSharedRenSignerSchedule,
	resolveReviewSessionSignerSlots,
	roleLabelForSignerSchedule,
} from "../lib/ren-signer-meeting-schedules"
import { DocumentReviewQuoteDialog } from "./document-review-quote-dialog"
import { SendReviewQuoteDialog } from "./send-review-quote-dialog"
import { SplitRenChildMeetingActions } from "./split-ren-child-meeting-actions"

function formatTimestamp(iso: string | Date): string {
	const date = typeof iso === "string" ? new Date(iso) : iso
	if (Number.isNaN(date.getTime())) return ""
	return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function renRecordingSummary(request: DocumentReviewRequest): string | null {
	if ((request.appointmentPurpose ?? "notarization") === "consultation") return null
	if (!sessionUsesVideoMeeting(request.sessionMode)) return null

	const clientOpted = Boolean(request.clientRecordingRequested)
	const enpOpted = Boolean(request.enpRecordingRequested)
	if (clientOpted && enpOpted) return "Yes — client and ENP"
	if (clientOpted) return "Yes — client only"
	if (enpOpted) return "Yes — ENP only"
	return "No"
}

function requestTotalPhp(request: DocumentReviewRequest): number | null {
	if (typeof request.quoteTotalPhp === "number" && request.quoteTotalPhp > 0) {
		return request.quoteTotalPhp
	}
	const total = request.files.reduce(
		(sum, file) => sum + (typeof file.feePhp === "number" && file.feePhp > 0 ? file.feePhp : 0),
		0
	)
	return total > 0 ? total : null
}

export function DocumentReviewDetailPageContent({ reviewRequestId }: { reviewRequestId: string }) {
	const router = useRouter()
	const requestQ = useDocumentReviewRequestQuery(reviewRequestId)
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isEnp = profile?.role === "enp"
	const claimMutation = useClaimDocumentReviewRequestMutation()
	const cancelMutation = useCancelDocumentReviewRequestMutation()
	const [reviewQuoteOpen, setReviewQuoteOpen] = React.useState(false)
	const [sendQuoteOpen, setSendQuoteOpen] = React.useState(false)
	const [quicksignBusy, setQuicksignBusy] = React.useState(false)
	const refetchReviewRequest = requestQ.refetch

	React.useEffect(() => {
		return subscribeQlegalEvent("document-review:updated", payload => {
			if (payload.reviewRequestId !== reviewRequestId) return
			void refetchReviewRequest()
		})
	}, [refetchReviewRequest, reviewRequestId])

	const request = requestQ.data
	const approvedMeetingAppointmentId =
		request?.status === "approved" &&
		request.approvedPath === "meeting" &&
		request.approvedAppointmentId
			? request.approvedAppointmentId
			: undefined
	const approvedMeetingQ = useAppointmentQuery(approvedMeetingAppointmentId)
	const refetchApprovedMeeting = approvedMeetingQ.refetch

	React.useEffect(() => {
		if (!approvedMeetingAppointmentId) return
		return subscribeQlegalEvent("appointments:updated", payload => {
			if (payload.appointmentId !== approvedMeetingAppointmentId) return
			void refetchApprovedMeeting()
			// Payment may confirm the appointment before the review payload is refreshed.
			void refetchReviewRequest()
		})
	}, [approvedMeetingAppointmentId, refetchApprovedMeeting, refetchReviewRequest])

	if (requestQ.isPending) {
		return <LoadingState message="Loading upload..." />
	}

	if (requestQ.isError) {
		return (
			<ErrorState message="Could not load this upload." onRetry={() => void requestQ.refetch()} />
		)
	}

	if (!request) {
		return (
			<EmptyState
				title="Upload not found"
				message="This upload may have been removed or is not available to your account."
			/>
		)
	}

	const totalPhp = requestTotalPhp(request)
	const recordingLabel = renRecordingSummary(request)
	const approvedMeetingHref = approvedMeetingAppointmentId
		? (`/appointments/${approvedMeetingAppointmentId}` as Route)
		: null
	const isAssignedEnp = Boolean(isEnp && profile?.id && request.enpId === profile.id)
	const approvedMeetingStarted =
		approvedMeetingQ.data?.status === "in_session" && approvedMeetingQ.data.canRejoin
	const childAppointmentIds = request?.childAppointmentIds ?? []
	const hasSplitRenChildren = childAppointmentIds.length > 0
	const meetingEligibleForStart =
		Boolean(approvedMeetingHref) && isAssignedEnp && !approvedMeetingStarted && !hasSplitRenChildren
	const startWindowOpen = approvedMeetingQ.data?.canStart === true
	const showStartMeeting = meetingEligibleForStart && startWindowOpen
	const showPrepareLobby = meetingEligibleForStart && !startWindowOpen
	const showJoinMeeting = Boolean(
		approvedMeetingHref && approvedMeetingStarted && !hasSplitRenChildren
	)
	const showWaitingForEnp = Boolean(
		approvedMeetingHref && !isAssignedEnp && !approvedMeetingStarted && !hasSplitRenChildren
	)
	const canOpenIen =
		isEnp &&
		request.status === "approved" &&
		request.approvedPath === "quicksign" &&
		Boolean(request.activeQuicksignProjectId)

	const isApprovedMeeting =
		request.status === "approved" && request.approvedPath === "meeting"
	const signerSlots = resolveReviewSessionSignerSlots({
		request,
		appointment: approvedMeetingQ.data ?? null,
	})
	const nonEnpSignerSlots = nonEnpSessionSignerSlots(signerSlots)
	const showSplitSignerSchedules =
		isApprovedMeeting &&
		sessionUsesVideoMeeting(request.sessionMode) &&
		!isSharedRenSignerSchedule(signerSlots) &&
		nonEnpSignerSlots.length > 0
	const meetingScheduleIso =
		approvedMeetingQ.data?.scheduledAt?.trim() ||
		request.quoteScheduledAt?.trim() ||
		(isSharedRenSignerSchedule(signerSlots)
			? (nonEnpSignerSlots[0]?.scheduledAt?.trim() ?? signerSlots[0]?.scheduledAt?.trim() ?? "")
			: "") ||
		null
	const statusDescription = (() => {
		if (request.status === "quote_sent") {
			return isEnp
				? "Waiting for the client to review and pay."
				: "Review the quote and continue to payment."
		}
		if (request.status === "approved") {
			if (isApprovedMeeting && (showSplitSignerSchedules || hasSplitRenChildren)) {
				return "Separate signer meetings are scheduled below."
			}
			if (isApprovedMeeting && meetingScheduleIso) {
				return `Meeting scheduled for ${formatSlotIso(meetingScheduleIso)}.`
			}
			return "The quote has been accepted."
		}
		if (request.status === "pending") return "The ENP is reviewing this upload."
		if (request.status === "open") return "This upload is waiting to be claimed."
		return request.declineReason ?? request.rejectionReason ?? "No further action is needed."
	})()

	async function claimRequest() {
		try {
			await claimMutation.mutateAsync(request.id)
			toast.success("Upload claimed")
			await requestQ.refetch()
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not claim this upload")
		}
	}

	async function cancelRequest() {
		try {
			await cancelMutation.mutateAsync(request.id)
			toast.success("Request cancelled")
			await requestQ.refetch()
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Cancellation failed")
		}
	}

	async function openIenSession() {
		if (!canOpenIen || quicksignBusy) return
		setQuicksignBusy(true)
		try {
			await prepareReviewQuicksignSession(request)
			router.push("/ien-session")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not open IEN session")
		} finally {
			setQuicksignBusy(false)
		}
	}

	return (
		<div className="space-y-5">
			<DocumentReviewQuoteDialog
				request={request}
				open={reviewQuoteOpen}
				onOpenChange={setReviewQuoteOpen}
				onResponded={() => void requestQ.refetch()}
			/>
			<SendReviewQuoteDialog
				request={request}
				open={sendQuoteOpen}
				onOpenChange={setSendQuoteOpen}
				onSent={() => void requestQ.refetch()}
			/>

			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="space-y-2">
					<Link
						href={"/upload-document" as Route}
						className={buttonVariants({ variant: "ghost", size: "sm" })}
					>
						Back to upload list
					</Link>
					<div className="space-y-2">
						<div className="flex flex-wrap items-center gap-2">
							<h1 className="text-2xl leading-tight font-semibold">{request.title}</h1>
							<Badge variant={REVIEW_STATUS_VARIANT[request.status]}>
								{reviewStatusLabel(
									request.status,
									request.approvedPath,
									request.notarizationComplete
								)}
							</Badge>
						</div>
						<p className="text-muted-foreground text-sm">
							{request.enpName ? request.enpName : "Waiting for ENP assignment"}
						</p>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{!isEnp && request.status === "quote_sent" ? (
						<Button type="button" onClick={() => setReviewQuoteOpen(true)}>
							Review quote
						</Button>
					) : null}
					{isEnp && request.status === "open" ? (
						<Button
							type="button"
							onClick={() => void claimRequest()}
							disabled={claimMutation.isPending}
						>
							{claimMutation.isPending ? "Claiming..." : "Claim upload"}
						</Button>
					) : null}
					{isEnp && request.status === "pending" ? (
						<Button type="button" onClick={() => setSendQuoteOpen(true)}>
							Send quote
						</Button>
					) : null}
					{showStartMeeting && approvedMeetingHref ? (
						<Link href={`${approvedMeetingHref}/lobby` as Route} className={buttonVariants()}>
							Start meeting
						</Link>
					) : null}
					{showPrepareLobby && approvedMeetingHref ? (
						<>
							<Button
								type="button"
								disabled
								title="Start opens shortly before the scheduled signing time."
							>
								Start meeting
							</Button>
							<Link
								href={`${approvedMeetingHref}/lobby` as Route}
								className={buttonVariants({ variant: "outline" })}
							>
								Prepare lobby
							</Link>
						</>
					) : null}
					{showJoinMeeting && approvedMeetingHref ? (
						<Link href={`${approvedMeetingHref}/lobby` as Route} className={buttonVariants()}>
							Join meeting
						</Link>
					) : null}
					{hasSplitRenChildren && isAssignedEnp ? (
						<SplitRenChildMeetingActions
							childAppointmentIds={childAppointmentIds}
							slots={signerSlots}
						/>
					) : null}
					{showWaitingForEnp ? (
						<span className="text-muted-foreground text-xs">Waiting for ENP to start</span>
					) : null}
					{canOpenIen ? (
						<Button type="button" onClick={() => void openIenSession()} disabled={quicksignBusy}>
							{quicksignBusy ? "Opening..." : "Open IEN session"}
						</Button>
					) : null}
					{!isEnp && ["open", "pending", "quote_sent"].includes(request.status) ? (
						<Button
							type="button"
							variant="outline"
							onClick={() => void cancelRequest()}
							disabled={cancelMutation.isPending}
						>
							Cancel
						</Button>
					) : null}
				</div>
			</div>

			<div className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
				<Card>
					<CardHeader>
						<CardTitle>Upload details</CardTitle>
						<CardDescription>
							{formatTimestamp(request.createdAt)} · {sessionModeLabel(request.sessionMode)}
						</CardDescription>
					</CardHeader>
					<CardContent className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Client
							</p>
							<p className="text-sm font-medium">{request.clientName}</p>
						</div>
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								ENP
							</p>
							<p className="text-sm font-medium">{request.enpName ?? "Not assigned"}</p>
						</div>
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Quote
							</p>
							<p className="text-sm font-medium">
								{totalPhp ? formatPhp(totalPhp) : "Not quoted yet"}
							</p>
						</div>
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Documents
							</p>
							<p className="text-sm font-medium">
								{request.files.length} document{request.files.length === 1 ? "" : "s"}
							</p>
						</div>
						{isApprovedMeeting && meetingScheduleIso && !showSplitSignerSchedules ? (
							<div className="space-y-1 sm:col-span-2">
								<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
									Schedule
								</p>
								<p className="text-sm font-medium">{formatSlotIso(meetingScheduleIso)}</p>
							</div>
						) : null}
						{showSplitSignerSchedules ? (
							<div className="space-y-2 sm:col-span-2">
								<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
									Signer schedules
								</p>
								<ul className="space-y-1.5">
									{nonEnpSignerSlots.map((slot, index) => (
										<li key={`${slot.role}-${slot.scheduledAt}-${index}`} className="text-sm">
											<span className="font-medium">{roleLabelForSignerSchedule(slot.role)}</span>
											<span className="text-muted-foreground">
												{" "}
												· {formatSignerScheduleLabel(slot.scheduledAt)}
											</span>
										</li>
									))}
								</ul>
								<p className="text-muted-foreground text-xs leading-relaxed">
									You sign last in each signer meeting.
								</p>
							</div>
						) : null}
						{recordingLabel ? (
							<div className="space-y-1 sm:col-span-2">
								<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
									Recording
								</p>
								<p className="text-sm font-medium">{recordingLabel}</p>
								<p className="text-muted-foreground text-xs leading-relaxed">
									Only parties who opted in can access the session recording after the meeting.
								</p>
							</div>
						) : null}
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Status</CardTitle>
						<CardDescription>{statusDescription}</CardDescription>
					</CardHeader>
				</Card>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Documents</CardTitle>
					<CardDescription>Files attached to this upload.</CardDescription>
				</CardHeader>
				<CardContent>
					<ul className="grid gap-2">
						{request.files.map(file => (
							<li
								key={file.fileObjectId}
								className="bg-muted/30 flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
							>
								<div className="min-w-0">
									<p className="truncate font-medium">{file.displayName ?? "Document"}</p>
									<p className="text-muted-foreground text-xs">{formatBytes(file.sizeBytes)}</p>
								</div>
								{typeof file.feePhp === "number" && file.feePhp > 0 ? (
									<p className="shrink-0 font-medium">{formatPhp(file.feePhp)}</p>
								) : null}
							</li>
						))}
					</ul>
				</CardContent>
			</Card>
		</div>
	)
}
