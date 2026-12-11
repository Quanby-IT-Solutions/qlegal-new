"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft01Icon, BubbleChatIcon, ViewFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { UserProfile } from "@repo/contracts"

import { EmptyState, ErrorState } from "@/core/components/shared-states"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { DocumentPreviewWithKycPanel } from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { DmPeerChatSheet } from "@/features/messages/components/dm-peer-chat-sheet"
import { NotarialCredentialsRequiredDialog } from "@/features/profile/components/notarial-credentials-required-dialog"
import { needsNotarialCredentialsForQuote } from "@/features/profile/lib/notarial-credentials-gate"

import { useDocumentReviewRequestQuery } from "../api/document-review.hooks"
import { appointmentPathAfterQuoteSent } from "../lib/appointment-path-after-quote-sent"
import { reviewRequestDetailHref } from "../lib/send-quote-href"
import { DocumentReviewDetailSkeleton } from "./document-review-detail-skeleton"
import { SendReviewQuoteDialog } from "./send-review-quote-dialog"

/**
 * Full-page Send quote (ENP). Document preview and QChat with the client on the left,
 * the quote form (document type, notarial act, signers, fees, schedule) on the right.
 * Below `lg` everything stacks; preview and chat collapse behind toggles.
 */
export function SendQuotePageContent({ reviewRequestId }: { reviewRequestId: string }) {
	const router = useRouter()
	const requestQ = useDocumentReviewRequestQuery(reviewRequestId)
	const profileQ = useAuthProfileMeQuery()
	const request = requestQ.data
	const profile = profileQ.data as UserProfile | undefined
	const detailHref = reviewRequestDetailHref(reviewRequestId) as Route
	const [previewOpen, setPreviewOpen] = React.useState(false)
	const [chatOpen, setChatOpen] = React.useState(false)
	const [credentialsGateOpen, setCredentialsGateOpen] = React.useState(true)

	const leave = React.useCallback(() => router.push(detailHref), [router, detailHref])

	if (requestQ.isPending || profileQ.isPending) {
		return (
			<div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
				<DocumentReviewDetailSkeleton />
			</div>
		)
	}

	if (requestQ.isError) {
		return (
			<div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
				<ErrorState message="Could not load this upload." onRetry={() => void requestQ.refetch()} />
			</div>
		)
	}

	if (!request) {
		return (
			<div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
				<EmptyState
					title="Upload not found"
					message="This upload may have been removed or is not available to your account."
				/>
			</div>
		)
	}

	const viewerIsClient = Boolean(profile?.id && request.clientId === profile.id)
	if (viewerIsClient || request.status !== "pending") {
		return (
			<div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
				<EmptyState
					title="No quote to send"
					message={
						viewerIsClient
							? "Your notary prepares the quote for this upload."
							: "This upload is no longer waiting for a quote."
					}
				/>
				<div className="flex justify-center">
					<Button nativeButton={false} variant="outline" render={<Link href={detailHref} />}>
						Back to request
					</Button>
				</div>
			</div>
		)
	}

	if (needsNotarialCredentialsForQuote(profile, request.appointmentPurpose) && profile) {
		return (
			<div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
				<NotarialCredentialsRequiredDialog
					open={credentialsGateOpen}
					onOpenChange={setCredentialsGateOpen}
					profile={profile}
				/>
				<EmptyState
					title="Add your notarial credentials"
					message="Complete your notarial credentials in your profile before sending a quote."
				/>
				<div className="flex justify-center">
					<Button nativeButton={false} variant="outline" render={<Link href={detailHref} />}>
						Back to request
					</Button>
				</div>
			</div>
		)
	}

	function onSent(sent: { quoteAppointmentId?: string | null }) {
		const appointmentPath = appointmentPathAfterQuoteSent(sent.quoteAppointmentId)
		router.push((appointmentPath ?? detailHref) as Route)
	}

	// RON-192: a Certified True Copy keeps its fee-only quote dialog over this page.
	if (request.ctc) {
		return (
			<div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
				<SendReviewQuoteDialog
					request={request}
					open
					onOpenChange={open => {
						if (!open) leave()
					}}
					onSent={onSent}
				/>
			</div>
		)
	}

	const chatPeerId = request.clientId
	const fileName = (fileObjectId: string | null) => {
		const file = request.files.find(item => item.fileObjectId === fileObjectId)
		return file?.displayName?.trim() || "Document"
	}

	return (
		<div className="pb-[env(safe-area-inset-bottom)]">
			{/* Below md the quote form shows its own back button in the header card. */}
			<div className="mx-auto hidden w-full max-w-7xl px-4 pt-4 md:block">
				<Link
					href={detailHref}
					className="text-primary inline-flex items-center gap-1.5 text-sm font-semibold dark:text-blue-300"
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" aria-hidden />
					Back to request
				</Link>
			</div>
			<SendReviewQuoteDialog
				request={request}
				open
				presentation="page"
				onOpenChange={open => {
					if (!open) leave()
				}}
				onSent={onSent}
				renderPageAside={activeFileObjectId => (
					<>
						<section
							aria-label="Document preview"
							className="bg-card overflow-hidden rounded-2xl border"
						>
							<div className="flex items-center justify-between gap-2 border-b px-4 py-3">
								<div className="min-w-0">
									<h2 className="text-sm font-semibold">Document preview</h2>
									<p className="text-muted-foreground truncate text-xs">
										{fileName(activeFileObjectId)}
									</p>
								</div>
								<Button
									type="button"
									variant="outline"
									size="sm"
									className="shrink-0 lg:hidden"
									aria-expanded={previewOpen}
									aria-controls="send-quote-preview-body"
									onClick={() => setPreviewOpen(value => !value)}
								>
									<HugeiconsIcon icon={ViewFreeIcons} className="size-3.5" aria-hidden />
									<span className="ml-1.5">{previewOpen ? "Hide" : "Show"}</span>
								</Button>
							</div>
							<div
								id="send-quote-preview-body"
								className={cn(
									"h-[60dvh] lg:block lg:h-[min(70dvh,48rem)]",
									!previewOpen && "hidden"
								)}
							>
								{activeFileObjectId ? (
									<DocumentPreviewWithKycPanel
										fileObjectId={activeFileObjectId}
										displayName={fileName(activeFileObjectId)}
										className="h-full"
									/>
								) : null}
							</div>
						</section>
						{chatPeerId ? (
							<section
								aria-label="QChat with the client"
								className="bg-card overflow-hidden rounded-2xl border"
							>
								<div className="flex items-center justify-between gap-2 border-b px-4 py-3">
									<h2 className="text-sm font-semibold">QChat with {request.clientName}</h2>
									<Button
										type="button"
										variant="outline"
										size="sm"
										className="shrink-0"
										aria-expanded={chatOpen}
										aria-controls="send-quote-chat-body"
										onClick={() => setChatOpen(value => !value)}
									>
										<HugeiconsIcon icon={BubbleChatIcon} className="size-3.5" aria-hidden />
										<span className="ml-1.5">{chatOpen ? "Hide" : "Open chat"}</span>
									</Button>
								</div>
								{chatOpen ? (
									<div id="send-quote-chat-body" className="h-[28rem]">
										<DmPeerChatSheet
											presentation="inline"
											open={chatOpen}
											onOpenChange={setChatOpen}
											peerUserId={chatPeerId}
											peerName={request.clientName}
											contextLabel={request.title}
										/>
									</div>
								) : null}
							</section>
						) : null}
					</>
				)}
			/>
		</div>
	)
}
