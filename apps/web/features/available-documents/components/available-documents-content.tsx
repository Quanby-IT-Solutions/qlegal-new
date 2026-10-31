"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"

import {
	availableDocumentQuoteWindowOpen,
	countAvailableDocumentCategories,
	matchesAvailableDocumentCategory,
	PH_NOTARIAL_DOCUMENT_TYPES,
	type AvailableDocument,
	type AvailableDocumentCategoryFilter,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { EmptyState, ErrorState, LoadingState } from "@/core/components/shared-states"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useClaimDocumentReviewRequestMutation } from "@/features/document-review/api/document-review.hooks"
import { MarketplaceOfferCountdown } from "@/features/document-review/components/marketplace-offer-countdown"
import { SendReviewQuoteDialog } from "@/features/document-review/components/send-review-quote-dialog"
import { clientMustDecideAssignedEnp } from "@/features/document-review/lib/client-enp-decision"
import {
	isConsultationOnlyPurpose,
	isLawyerAccount,
} from "@/features/profile/lib/account-role-badge"
import { useDocumentReviewQreditPreview } from "@/features/tokens/components/enp-session-qredit-estimate"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

import {
	useAvailableDocumentsQuery,
	useInvalidateAvailableDocuments,
} from "../api/available-documents.hooks"
import {
	availableDocumentCategoryShortLabel,
	availableDocumentTypeLabel,
} from "../lib/available-documents-route"

function formatUploadedAt(iso: string): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return ""
	return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

function reclaimMinutesLeft(reclaimAvailableAt: string | null, nowMs: number): number | null {
	if (!reclaimAvailableAt) return null
	const reclaimAt = Date.parse(reclaimAvailableAt)
	if (!Number.isFinite(reclaimAt) || reclaimAt <= nowMs) return null
	return Math.max(1, Math.ceil((reclaimAt - nowMs) / 60_000))
}

function AvailableDocumentClaimButton({
	row,
	pending,
	nowMs,
	onClaim,
}: {
	row: AvailableDocument
	pending: boolean
	nowMs: number
	onClaim: (reviewRequestId: string) => void
}) {
	const qreditGateQ = useDocumentReviewQreditPreview(row.reviewRequestId, null, { enabled: true })
	const reclaimMinutes = reclaimMinutesLeft(row.reclaimAvailableAt, nowMs)
	const qreditBlocked = Boolean(qreditGateQ.preview && qreditGateQ.insufficientQredits)
	const title = reclaimMinutes
		? `You can approve this upload again in ${reclaimMinutes} minute${reclaimMinutes === 1 ? "" : "s"}`
		: row.alreadyApprovedByViewer
			? "You already approved this upload once"
			: row.viewerBusyWithExclusiveUpload
				? "You already have 3 active approvals. Finish or release one before approving another"
				: qreditBlocked && qreditGateQ.shortfall > 0
					? `You need ${formatQreditsLabel(qreditGateQ.shortfall)} more before you can proceed. Buy Qredits on Profile.`
					: undefined

	return (
		<Button
			type="button"
			onClick={() => onClaim(row.reviewRequestId)}
			disabled={
				pending ||
				Boolean(reclaimMinutes) ||
				row.alreadyApprovedByViewer ||
				row.viewerBusyWithExclusiveUpload ||
				qreditBlocked
			}
			title={title}
		>
			{pending ? "Approving…" : "Approve"}
		</Button>
	)
}

export function AvailableDocumentsContent() {
	const searchParams = useSearchParams()
	const highlightedReviewId = searchParams.get("review")?.trim() || null
	const profileQ = useAuthProfileMeQuery()
	const consultationsOnly = isLawyerAccount(profileQ.data)
	const documentsQ = useAvailableDocumentsQuery()
	const invalidate = useInvalidateAvailableDocuments()
	const claimMutation = useClaimDocumentReviewRequestMutation()
	const [filter, setFilter] = React.useState<AvailableDocumentCategoryFilter>("all")
	const [nowMs, setNowMs] = React.useState(() => Date.now())
	const [quoteTarget, setQuoteTarget] = React.useState<DocumentReviewRequest | null>(null)

	React.useEffect(() => {
		const offOpen = subscribeQlegalEvent("document-review:open", () => invalidate())
		const offUpdated = subscribeQlegalEvent("document-review:updated", () => invalidate())
		return () => {
			offOpen()
			offUpdated()
		}
	}, [invalidate])

	const sourceRows = React.useMemo(() => documentsQ.data ?? [], [documentsQ.data])
	const hasQuoteWindow = sourceRows.some(row => Boolean(row.offersOpenUntil))

	React.useEffect(() => {
		if (!hasQuoteWindow) return
		const id = window.setInterval(() => setNowMs(Date.now()), 1000)
		return () => window.clearInterval(id)
	}, [hasQuoteWindow])

	const openRows = React.useMemo(() => {
		return sourceRows.filter(row => {
			if (!availableDocumentQuoteWindowOpen(row.offersOpenUntil, nowMs)) return false
			if (consultationsOnly && !isConsultationOnlyPurpose(row.appointmentPurpose)) return false
			return true
		})
	}, [consultationsOnly, nowMs, sourceRows])

	const counts = React.useMemo(() => countAvailableDocumentCategories(openRows), [openRows])
	const visibleRows = React.useMemo(
		() => openRows.filter(row => matchesAvailableDocumentCategory(row, filter)),
		[filter, openRows]
	)

	React.useEffect(() => {
		if (!highlightedReviewId) return
		document.getElementById(`available-document-${highlightedReviewId}`)?.scrollIntoView({
			block: "center",
		})
	}, [highlightedReviewId, visibleRows])

	async function claimRequest(reviewRequestId: string) {
		try {
			const updated = await claimMutation.mutateAsync(reviewRequestId)
			const waiting = clientMustDecideAssignedEnp(updated)
			toast.success(
				waiting
					? "Upload approved — waiting for the client to accept you"
					: "Upload approved — send your quote next"
			)
			if (!waiting) setQuoteTarget(updated)
			invalidate()
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not approve upload"))
		}
	}

	if (documentsQ.isLoading) {
		return <LoadingState message="Loading available documents…" />
	}

	if (documentsQ.isError) {
		return (
			<ErrorState
				message="Could not load available documents."
				onRetry={() => void documentsQ.refetch()}
			/>
		)
	}

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap gap-2" role="group" aria-label="Document type">
				<CategoryFilterButton
					label="All"
					count={counts.all}
					pressed={filter === "all"}
					onClick={() => setFilter("all")}
				/>
				{PH_NOTARIAL_DOCUMENT_TYPES.map(category => (
					<CategoryFilterButton
						key={category}
						label={availableDocumentCategoryShortLabel(category)}
						count={counts[category]}
						pressed={filter === category}
						onClick={() => setFilter(category)}
					/>
				))}
			</div>

			{visibleRows.length === 0 ? (
				<EmptyState
					title="No available documents"
					message={
						filter === "all"
							? "Client uploads in the open pool show up here. Claimed requests and closed quote windows leave this list."
							: `No ${availableDocumentCategoryShortLabel(filter)} documents are open for quotes.`
					}
				/>
			) : (
				<ul className="flex flex-col gap-3">
					{visibleRows.map(row => {
						const pending =
							claimMutation.isPending && claimMutation.variables === row.reviewRequestId
						const highlighted = highlightedReviewId === row.reviewRequestId
						return (
							<li key={`${row.reviewRequestId}:${row.documentKey}`}>
								<Card
									id={highlighted ? `available-document-${row.reviewRequestId}` : undefined}
									className={cn(highlighted && "ring-primary ring-2")}
								>
									<CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
										<div className="min-w-0 space-y-1">
											<p className="text-muted-foreground text-sm">
												{availableDocumentTypeLabel(row)}
											</p>
											<h2 className="truncate text-base font-semibold">{row.documentName}</h2>
											<p className="text-muted-foreground text-sm">
												Uploaded {formatUploadedAt(row.uploadedAt)}
												{row.clientName ? ` · ${row.clientName}` : ""}
											</p>
											{row.offersOpenUntil ? (
												<MarketplaceOfferCountdown
													offersOpenUntil={row.offersOpenUntil}
													variant="badge"
													isEnp
												/>
											) : (
												<p className="text-sm">Open for quotes</p>
											)}
										</div>
										<AvailableDocumentClaimButton
											row={row}
											pending={pending}
											nowMs={nowMs}
											onClaim={id => void claimRequest(id)}
										/>
									</CardContent>
								</Card>
							</li>
						)
					})}
				</ul>
			)}

			<SendReviewQuoteDialog
				request={quoteTarget}
				open={quoteTarget !== null}
				onOpenChange={open => {
					if (!open) setQuoteTarget(null)
				}}
				onSent={() => {
					setQuoteTarget(null)
					invalidate()
				}}
			/>
		</div>
	)
}

function CategoryFilterButton({
	label,
	count,
	pressed,
	onClick,
}: {
	label: string
	count: number
	pressed: boolean
	onClick: () => void
}) {
	return (
		<Button
			type="button"
			variant={pressed ? "default" : "outline"}
			aria-pressed={pressed}
			onClick={onClick}
		>
			{label} <span className="tabular-nums">{count}</span>
		</Button>
	)
}
