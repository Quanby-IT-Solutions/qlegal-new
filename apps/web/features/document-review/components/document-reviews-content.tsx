"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import {
	useCancelDocumentReviewRequestMutation,
	useDocumentReviewRequestsQuery,
	type DocumentReviewRequest,
} from "../api/document-review.hooks"
import { ApproveReviewDialog } from "./approve-review-dialog"
import { DocumentReviewCard } from "./document-review-card"
import { DocumentReviewQuoteDialog } from "./document-review-quote-dialog"
import { RejectReviewDialog } from "./reject-review-dialog"
import { SendReviewQuoteDialog } from "./send-review-quote-dialog"

type StatusTab = DocumentReviewRequest["status"] | "all"

const TAB_ORDER: { key: StatusTab; label: string }[] = [
	{ key: "all", label: "All" },
	{ key: "pending", label: "Pending" },
	{ key: "quote_sent", label: "Quoted" },
	{ key: "approved", label: "Accepted" },
	{ key: "rejected", label: "Rejected" },
	{ key: "declined", label: "Declined" },
	{ key: "cancelled", label: "Cancelled" },
]

export function DocumentReviewsContent() {
	const queryClient = useQueryClient()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isEnp = profile?.role === "enp"

	const listQuery = useDocumentReviewRequestsQuery()
	const requests = React.useMemo(() => listQuery.data ?? [], [listQuery.data])

	const cancelMutation = useCancelDocumentReviewRequestMutation()

	const [activeTab, setActiveTab] = React.useState<StatusTab>("all")
	const [approveTarget, setApproveTarget] = React.useState<DocumentReviewRequest | null>(null)
	const [quoteTarget, setQuoteTarget] = React.useState<DocumentReviewRequest | null>(null)
	const [reviewQuoteTarget, setReviewQuoteTarget] = React.useState<DocumentReviewRequest | null>(
		null
	)
	const [rejectTarget, setRejectTarget] = React.useState<DocumentReviewRequest | null>(null)

	React.useEffect(() => {
		const offPending = subscribeQlegalEvent("document-review:pending", () => {
			void queryClient.invalidateQueries()
		})
		const offUpdated = subscribeQlegalEvent("document-review:updated", () => {
			void queryClient.invalidateQueries()
		})
		return () => {
			offPending()
			offUpdated()
		}
	}, [queryClient])

	const counts = React.useMemo(() => {
		const c: Record<StatusTab, number> = {
			all: requests.length,
			pending: 0,
			quote_sent: 0,
			approved: 0,
			rejected: 0,
			declined: 0,
			cancelled: 0,
		}
		for (const r of requests) c[r.status]++
		return c
	}, [requests])

	const filtered = React.useMemo(
		() => (activeTab === "all" ? requests : requests.filter(r => r.status === activeTab)),
		[requests, activeTab]
	)

	async function cancelRequest(id: string) {
		try {
			await cancelMutation.mutateAsync(id)
			toast.success("Request cancelled")
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Cancellation failed")
		}
	}

	return (
		<>
			<Tabs value={activeTab} onValueChange={v => setActiveTab(v as StatusTab)} className="w-full">
				<TabsList className="h-auto w-full flex-wrap justify-start gap-1 sm:w-auto">
					{TAB_ORDER.map(t => (
						<TabsTrigger key={t.key} value={t.key} className="shrink-0">
							{t.label}
							<Badge variant="secondary" className="ml-1.5 text-[10px]">
								{counts[t.key]}
							</Badge>
						</TabsTrigger>
					))}
				</TabsList>

				<TabsContent value={activeTab} className="space-y-3 pt-4">
					{listQuery.isLoading ? (
						<div className="text-muted-foreground text-sm">Loading…</div>
					) : listQuery.isError ? (
						<div className="text-destructive text-sm">
							Could not load review requests. Please try again.
						</div>
					) : filtered.length === 0 ? (
						<div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
							No{" "}
							{activeTab === "all"
								? ""
								: `${TAB_ORDER.find(t => t.key === activeTab)?.label?.toLowerCase() ?? activeTab} `}
							review requests yet.
						</div>
					) : (
						filtered.map(r => (
							<DocumentReviewCard
								key={r.id}
								request={r}
								isEnp={isEnp}
								onCancel={id => void cancelRequest(id)}
								cancelPending={cancelMutation.isPending}
								onReviewQuote={setReviewQuoteTarget}
								onSendQuote={setQuoteTarget}
								onReject={setRejectTarget}
								onApproveIen={setApproveTarget}
							/>
						))
					)}
				</TabsContent>
			</Tabs>

			<ApproveReviewDialog
				request={approveTarget}
				open={approveTarget !== null}
				onOpenChange={open => !open && setApproveTarget(null)}
			/>
			<SendReviewQuoteDialog
				request={quoteTarget}
				open={quoteTarget !== null}
				onOpenChange={open => !open && setQuoteTarget(null)}
				onSent={() => setActiveTab("quote_sent")}
			/>
			<DocumentReviewQuoteDialog
				request={reviewQuoteTarget}
				open={reviewQuoteTarget !== null}
				onOpenChange={open => !open && setReviewQuoteTarget(null)}
				onResponded={() => setActiveTab("approved")}
			/>
			<RejectReviewDialog
				request={rejectTarget}
				open={rejectTarget !== null}
				onOpenChange={open => !open && setRejectTarget(null)}
			/>
		</>
	)
}
