"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import type { DocumentReviewRequest, UserProfile } from "@repo/contracts"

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
import { ClientCancelAppointmentButton } from "@/features/appointments/components/client-cancel-appointment-button"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import {
	useCancelDocumentReviewRequestMutation,
	useClaimDocumentReviewRequestMutation,
	useDocumentReviewRequestQuery,
} from "../api/document-review.hooks"
import {
	formatBytes,
	REVIEW_STATUS_VARIANT,
	reviewStatusLabel,
	sessionModeLabel,
} from "../lib/constants"
import {
	DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM,
	documentReviewClaimAndQuoteRequested,
} from "../lib/document-review-claim-link"
import { prepareReviewQuicksignSession } from "../lib/launch-review-quicksign"
import { DocumentReviewClaimShare } from "./document-review-claim-share"
import { DocumentReviewQuoteDialog } from "./document-review-quote-dialog"
import { SendReviewQuoteDialog } from "./send-review-quote-dialog"

function formatTimestamp(iso: string | Date): string {
	const date = typeof iso === "string" ? new Date(iso) : iso
	if (Number.isNaN(date.getTime())) return ""
	return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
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
	const searchParams = useSearchParams()
	const requestQ = useDocumentReviewRequestQuery(reviewRequestId)
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isEnp = profile?.role === "enp"
	const claimMutation = useClaimDocumentReviewRequestMutation()
	const cancelMutation = useCancelDocumentReviewRequestMutation()
	const [reviewQuoteOpen, setReviewQuoteOpen] = React.useState(false)
	const [sendQuoteOpen, setSendQuoteOpen] = React.useState(false)
	const [quicksignBusy, setQuicksignBusy] = React.useState(false)
	const claimAndQuoteHandledRef = React.useRef(false)
	const refetchReviewRequest = requestQ.refetch
	const claimAndQuoteRequested = documentReviewClaimAndQuoteRequested(searchParams)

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
	const approvedMeeting = approvedMeetingQ.data
	const refetchApprovedMeeting = approvedMeetingQ.refetch

	React.useEffect(() => {
		if (!approvedMeetingAppointmentId) return
		return subscribeQlegalEvent("appointments:updated", payload => {
			if (payload.appointmentId !== approvedMeetingAppointmentId) return
			void refetchApprovedMeeting()
		})
	}, [approvedMeetingAppointmentId, refetchApprovedMeeting])

	function clearClaimAndQuoteParam() {
		const params = new URLSearchParams(searchParams.toString())
		params.delete(DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM)
		const query = params.toString()
		router.replace(
			(query
				? `/upload-document/${reviewRequestId}?${query}`
				: `/upload-document/${reviewRequestId}`) as Route
		)
	}

	React.useEffect(() => {
		if (!claimAndQuoteRequested || claimAndQuoteHandledRef.current) return
		if (profileQ.isPending || requestQ.isPending) return

		if (requestQ.isError || !request) {
			claimAndQuoteHandledRef.current = true
			toast.error("Could not open this upload for claiming.")
			clearClaimAndQuoteParam()
			return
		}

		claimAndQuoteHandledRef.current = true

		if (!isEnp) {
			toast.error("Sign in as a certified Electronic Notary to claim this upload.")
			clearClaimAndQuoteParam()
			return
		}

		const assignedToMe = Boolean(profile?.id && request.enpId === profile.id)

		void (async () => {
			try {
				if (request.status === "open") {
					await claimMutation.mutateAsync(request.id)
					toast.success("Upload claimed")
					await requestQ.refetch()
					setSendQuoteOpen(true)
				} else if (request.status === "pending" && assignedToMe) {
					setSendQuoteOpen(true)
				} else if (assignedToMe) {
					toast.message("This upload is already past the quote step.")
				} else {
					toast.error("This upload was already claimed by another notary.")
				}
			} catch (error) {
				toast.error(error instanceof Error ? error.message : "Could not claim this upload")
			} finally {
				clearClaimAndQuoteParam()
			}
		})()
		// Intentionally omit claimMutation / router — run once per claimAndQuote open.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot deep-link handler
	}, [
		claimAndQuoteRequested,
		isEnp,
		profile?.id,
		profileQ.isPending,
		request,
		requestQ.isError,
		requestQ.isPending,
		reviewRequestId,
	])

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
	const approvedMeetingHref = approvedMeetingAppointmentId
		? (`/appointments/${approvedMeetingAppointmentId}` as Route)
		: null
	const isAssignedEnp = Boolean(isEnp && profile?.id && request.enpId === profile.id)
	const showClientClaimShare = !isEnp && request.status === "open"
	const approvedMeetingStarted =
		approvedMeetingQ.data?.status === "in_session" && approvedMeetingQ.data.canRejoin
	const showStartMeeting = Boolean(approvedMeetingHref && isAssignedEnp && !approvedMeetingStarted)
	const showJoinMeeting = Boolean(approvedMeetingHref && approvedMeetingStarted)
	const showWaitingForEnp = Boolean(
		approvedMeetingHref && !isAssignedEnp && !approvedMeetingStarted
	)
	const canOpenIen =
		isEnp &&
		request.status === "approved" &&
		request.approvedPath === "quicksign" &&
		Boolean(request.activeQuicksignProjectId)

	async function claimRequest() {
		try {
			await claimMutation.mutateAsync(request.id)
			toast.success("Upload claimed")
			await requestQ.refetch()
			setSendQuoteOpen(true)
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
					{showJoinMeeting && approvedMeetingHref ? (
						<Link href={`${approvedMeetingHref}/lobby` as Route} className={buttonVariants()}>
							Join meeting
						</Link>
					) : null}
					{!isEnp && approvedMeeting ? (
						<ClientCancelAppointmentButton appointment={approvedMeeting} />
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
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Status</CardTitle>
						<CardDescription>
							{request.status === "quote_sent"
								? isEnp
									? "Waiting for the client to review and pay."
									: "Review the quote and continue to payment."
								: request.status === "approved"
									? "The quote has been accepted."
									: request.status === "pending"
										? "The ENP is reviewing this upload."
										: request.status === "open"
											? "This upload is waiting to be claimed."
											: (request.declineReason ??
												request.rejectionReason ??
												"No further action is needed.")}
						</CardDescription>
					</CardHeader>
					{showClientClaimShare ? (
						<CardContent>
							<DocumentReviewClaimShare reviewRequestId={request.id} variant="panel" />
						</CardContent>
					) : null}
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
