"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { FilterHorizontalFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/core/components/ui/sheet"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useBookingQuotePaymentReturnFromAltPayNet,
	type BookingQuotePaymentReturnSynced,
} from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	matchesPurposeTab,
	PURPOSE_TABS,
	shouldShowPurposeTabs,
	type PurposeTab,
} from "@/features/document-review/lib/review-purpose-tabs"
import { EnpIenLiveDemoPanel } from "@/features/guided-tours/components/enp-ien-live-demo-panel"
import { EnpIenSessionApprovedCard } from "@/features/guided-tours/components/enp-ien-session-approved-card"
import { EnpSendQuoteDemoDialog } from "@/features/guided-tours/components/enp-send-quote-demo-dialog"
import { PrincipalIenLiveDemoPanel } from "@/features/guided-tours/components/principal-ien-live-demo-panel"
import {
	PrincipalPayQuoteDemoDialog,
	PrincipalReviewQuoteDemoDialog,
} from "@/features/guided-tours/components/principal-review-quote-demo-dialog"
import {
	registerPrincipalIenDemoHandlers,
	registerSessionDemoHandlers,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { DmPeerChatSheet } from "@/features/messages/components/dm-peer-chat-sheet"
import { BookNotarizationPageActions } from "@/features/notary-directory/components/book-notarization-page-actions"
import {
	isConsultationOnlyPurpose,
	isLawyerAccount,
} from "@/features/profile/lib/account-role-badge"

import {
	useCancelDocumentReviewRequestMutation,
	useClaimDocumentReviewRequestMutation,
	useDocumentReviewRequestsQuery,
	type DocumentReviewRequest,
} from "../api/document-review.hooks"
import {
	matchesDocumentReviewDateFilter,
	type DocumentReviewDateFilter,
} from "../lib/document-review-date-filter"
import {
	readDocumentReviewLayout,
	writeDocumentReviewLayout,
	type DocumentReviewLayout,
} from "../lib/document-review-layout"
import { notifyPrincipalReviewAttention } from "../lib/notify-principal-review-attention"
import { subscribePrincipalReviewAttention } from "../lib/principal-review-approved-signal"
import { DocumentReviewCard } from "./document-review-card"
import { DocumentReviewDateFilterBar } from "./document-review-date-filter"
import { DocumentReviewLayoutToggle } from "./document-review-layout-toggle"
import { DocumentReviewQuoteDialog } from "./document-review-quote-dialog"
import { EnpUploadForClientDialog } from "./enp-upload-for-client-dialog"
import { RejectReviewDialog } from "./reject-review-dialog"
import { SendReviewQuoteDialog } from "./send-review-quote-dialog"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

type StatusTab = DocumentReviewRequest["status"] | "all" | "for_approval"

const TAB_ORDER: { key: StatusTab; label: string; enpOnly?: boolean }[] = [
	{ key: "all", label: "All" },
	{ key: "for_approval", label: "For approval", enpOnly: true },
	{ key: "open", label: "Available", enpOnly: true },
	{ key: "pending", label: "Pending", enpOnly: true },
	{ key: "quote_sent", label: "Quoted" },
	{ key: "approved", label: "Approved" },
	/**
	 * One tab for every way an upload stops.
	 *
	 * `rejected` meant the assigned ENP turned the upload down and `declined` meant the
	 * client turned the quote down — different actors, same outcome. Since the exclusive
	 * approval flow (2026-09-23) neither is written: both paths release the upload back to
	 * the open pool. What is left is rows from before that date, and three tabs asking the
	 * reader to know distinctions the product stopped making.
	 */
	{ key: "cancelled", label: "Cancelled" },
]

function matchesReviewStatusTab(request: DocumentReviewRequest, tab: StatusTab): boolean {
	if (tab === "all") return true
	if (tab === "for_approval") {
		return request.status === "open" || request.status === "pending"
	}
	if (tab === "cancelled") {
		return (
			request.status === "cancelled" ||
			request.status === "rejected" ||
			request.status === "declined"
		)
	}
	return request.status === tab
}

function DocumentReviewStatusMobileFilter({
	activeTab,
	counts,
	tabs,
	onChange,
}: {
	activeTab: StatusTab
	counts: Record<StatusTab, number>
	tabs: { key: StatusTab; label: string }[]
	onChange: (tab: StatusTab) => void
}) {
	const [open, setOpen] = React.useState(false)
	const activeLabel = tabs.find(t => t.key === activeTab)?.label ?? "All"

	function selectStatus(tab: StatusTab) {
		onChange(tab)
		setOpen(false)
	}

	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetTrigger
				nativeButton
				render={<Button variant="outline" size="sm" className="gap-1.5 sm:hidden" />}
			>
				<HugeiconsIcon icon={FilterHorizontalFreeIcons} className="size-4" strokeWidth={2} />
				Filter: {activeLabel}
			</SheetTrigger>
			<SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto rounded-t-2xl">
				<SheetHeader>
					<SheetTitle>Filter uploads</SheetTitle>
				</SheetHeader>
				<div className="space-y-2 px-4 pb-4">
					{tabs.map(status => {
						const checked = activeTab === status.key
						const id = `document-review-status-filter-${status.key}`

						return (
							<label
								key={status.key}
								htmlFor={id}
								className="border-border bg-card flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3"
							>
								<div className="flex min-w-0 items-center gap-3">
									<Checkbox
										id={id}
										checked={checked}
										onCheckedChange={() => selectStatus(status.key)}
										className="size-5"
									/>
									<span className="text-sm font-medium">{status.label}</span>
								</div>
								<Badge variant="secondary" className="shrink-0 text-[10px]">
									{counts[status.key]}
								</Badge>
							</label>
						)
					})}
				</div>
			</SheetContent>
		</Sheet>
	)
}

export function DocumentReviewsContent({
	showBookNotarizationActions = false,
	showEnpIenDemo = false,
	asPrincipal = false,
	purpose,
}: {
	showBookNotarizationActions?: boolean
	showEnpIenDemo?: boolean
	/** Show only the viewer's own uploads with principal actions, even when the viewer is an ENP. */
	asPrincipal?: boolean
	/**
	 * Which service this list is for, when a tab has already chosen.
	 *
	 * The Notarizations and Consultations tabs mount this component with one each; left
	 * unset — the notary's own queue at /document-reviews — the list carries its own filter
	 * instead.
	 */
	purpose?: PurposeTab
}) {
	const router = useRouter()
	const queryClient = useQueryClient()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const viewerId = profile?.id
	const isEnp = profile?.role === "enp" && !asPrincipal
	const consultationsOnly = isEnp && isLawyerAccount(profile)
	const isFirmEnp = isEnp && Boolean(profile?.firmBranding)
	const isMobile = useIsMobile()

	const listQuery = useDocumentReviewRequestsQuery()
	const requests = React.useMemo(() => {
		let all = listQuery.data ?? []
		if (viewerId && asPrincipal) all = all.filter(r => r.clientId === viewerId)
		else if (viewerId && isEnp) all = all.filter(r => r.clientId !== viewerId)
		if (!consultationsOnly) return all
		return all.filter(r => isConsultationOnlyPurpose(r.appointmentPurpose))
	}, [listQuery.data, viewerId, asPrincipal, isEnp, consultationsOnly])

	const cancelMutation = useCancelDocumentReviewRequestMutation()
	const claimMutation = useClaimDocumentReviewRequestMutation()

	const [activeTab, setActiveTab] = React.useState<StatusTab>("all")
	const [ownPurposeTab, setOwnPurposeTab] = React.useState<PurposeTab>("all")
	const purposeTab = purpose ?? ownPurposeTab
	const [quoteTarget, setQuoteTarget] = React.useState<DocumentReviewRequest | null>(null)
	const [reviewQuoteTarget, setReviewQuoteTarget] = React.useState<DocumentReviewRequest | null>(
		null
	)
	const [reviewQuoteOpenPayment, setReviewQuoteOpenPayment] = React.useState(false)
	const [rejectTarget, setRejectTarget] = React.useState<DocumentReviewRequest | null>(null)
	const [messageTarget, setMessageTarget] = React.useState<DocumentReviewRequest | null>(null)
	const [dateFilter, setDateFilter] = React.useState<DocumentReviewDateFilter>("all")
	const [layout, setLayout] = React.useState<DocumentReviewLayout>("list")
	const renderLayout: DocumentReviewLayout = isMobile ? "list" : layout

	React.useEffect(() => {
		setLayout(readDocumentReviewLayout())
	}, [])

	React.useEffect(() => {
		if (!showBookNotarizationActions || isEnp) return
		return registerPrincipalIenDemoHandlers({
			switchToQuotedTab: () => setActiveTab("quote_sent"),
		})
	}, [showBookNotarizationActions, isEnp])

	React.useEffect(() => {
		if (!showEnpIenDemo) return
		return registerSessionDemoHandlers({
			switchToApprovedTab: () => setActiveTab("approved"),
			navigateToQuicksign: () => router.push("/ien-session"),
		})
	}, [showEnpIenDemo, router])

	function handleLayoutChange(next: DocumentReviewLayout) {
		setLayout(next)
		writeDocumentReviewLayout(next)
	}

	const dateScopedRequests = React.useMemo(() => {
		if (!isEnp || dateFilter === "all") return requests
		return requests.filter(r => matchesDocumentReviewDateFilter(r.createdAt, dateFilter))
	}, [requests, isEnp, dateFilter])

	useBookingQuotePaymentReturnFromAltPayNet(
		React.useCallback(
			({ appointmentId, status }: BookingQuotePaymentReturnSynced) => {
				const match = requests.find(r => r.quoteAppointmentId === appointmentId)
				if (!match) return
				if (status.paid || match.status === "approved") {
					toast.success("Payment received — quote accepted")
					setActiveTab("approved")
					setReviewQuoteTarget(null)
					setReviewQuoteOpenPayment(false)
					return
				}
				if (match.status === "quote_sent" && !status.paid) {
					setReviewQuoteTarget(match)
					setReviewQuoteOpenPayment(true)
					setActiveTab("quote_sent")
				}
			},
			[requests]
		)
	)

	React.useEffect(() => {
		const offOpen = subscribeQlegalEvent("document-review:open", () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.list.key() })
		})
		const offPending = subscribeQlegalEvent("document-review:pending", () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.list.key() })
		})
		const offUpdated = subscribeQlegalEvent("document-review:updated", payload => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.list.key() })
			if (payload.reviewRequestId) {
				void queryClient.invalidateQueries({
					queryKey: api.documentReviewRequest.get.key({
						input: { id: payload.reviewRequestId },
					}),
				})
			}
		})
		return () => {
			offOpen()
			offPending()
			offUpdated()
		}
	}, [queryClient])

	// Principal: when list data flips to quote_sent / approved (WS or poll), toast + glow.
	// ENP: when a client accepts our quote, leave Available/Quoted for Approved.
	const priorStatusByIdRef = React.useRef<Map<string, DocumentReviewRequest["status"]>>(new Map())
	const statusBaselineReadyRef = React.useRef(false)

	React.useEffect(() => {
		const prior = priorStatusByIdRef.current

		if (!statusBaselineReadyRef.current) {
			if (listQuery.isLoading) return
			for (const request of requests) {
				prior.set(request.id, request.status)
			}
			statusBaselineReadyRef.current = true
			return
		}

		for (const request of requests) {
			const previous = prior.get(request.id)
			prior.set(request.id, request.status)

			if (!previous || previous === request.status) continue

			if (!isEnp) {
				if (request.status !== "quote_sent" && request.status !== "approved") continue
				// Only notary-driven transitions (waiting → quote/approved). Skip self-accept.
				if (previous !== "open" && previous !== "pending") continue

				notifyPrincipalReviewAttention({
					reviewRequestId: request.id,
					status: request.status,
					docTitle: request.title,
					onOpen: () => {
						setActiveTab(request.status === "quote_sent" ? "quote_sent" : "approved")
					},
				})
				continue
			}

			// ENP: client accepted our marketplace or directed quote.
			if (request.status !== "approved") continue
			if (previous !== "open" && previous !== "pending" && previous !== "quote_sent") continue
			if (!request.enpId || !profile?.id || request.enpId !== profile.id) continue

			const title = request.title.trim()
			toast.success(
				title ? `Client accepted your quote for “${title}”` : "Client accepted your quote",
				{
					action: {
						label: "View",
						onClick: () => setActiveTab("approved"),
					},
				}
			)
			setActiveTab("approved")
		}
	}, [isEnp, listQuery.isLoading, profile?.id, requests])

	React.useEffect(() => {
		if (isEnp) return
		return subscribePrincipalReviewAttention((_reviewRequestId, status) => {
			setActiveTab(status === "quote_sent" ? "quote_sent" : "approved")
		})
	}, [isEnp])

	// Service first, then status: the status counts have to describe the list you are looking
	// at, not the one you would see if you switched service.
	const purposeScopedRequests = React.useMemo(
		() => dateScopedRequests.filter(r => matchesPurposeTab(r, purposeTab)),
		[dateScopedRequests, purposeTab]
	)

	const counts = React.useMemo(() => {
		const c: Record<StatusTab, number> = {
			all: purposeScopedRequests.length,
			for_approval: 0,
			open: 0,
			pending: 0,
			quote_sent: 0,
			approved: 0,
			rejected: 0,
			declined: 0,
			cancelled: 0,
		}
		for (const r of purposeScopedRequests) {
			if (r.status === "open" || r.status === "pending") c.for_approval++
			// Legacy `rejected` / `declined` rows count under the one tab that shows them, or
			// the badge beside "Cancelled" reads lower than the list beneath it.
			c[r.status === "rejected" || r.status === "declined" ? "cancelled" : r.status]++
		}
		return c
	}, [purposeScopedRequests])

	const visibleTabs = React.useMemo(
		() =>
			TAB_ORDER.filter(t => {
				if (t.enpOnly && !isEnp) return false
				if (t.key === "open" && isFirmEnp) return false
				return true
			}),
		[isEnp, isFirmEnp]
	)

	React.useEffect(() => {
		if (isFirmEnp && activeTab === "open") setActiveTab("all")
	}, [isFirmEnp, activeTab])

	const showPurposeTabs = React.useMemo(
		() => !purpose && shouldShowPurposeTabs(dateScopedRequests, { consultationsOnly }),
		[consultationsOnly, dateScopedRequests, purpose]
	)

	const filtered = React.useMemo(
		() => purposeScopedRequests.filter(r => matchesReviewStatusTab(r, activeTab)),
		[purposeScopedRequests, activeTab]
	)

	async function cancelRequest(id: string) {
		try {
			const updated = await cancelMutation.mutateAsync(id)
			toast.success(
				updated.status === "open"
					? "Cancelled — upload returned to the open pool for other notaries"
					: "Request cancelled"
			)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Cancellation failed")
		}
	}

	async function approveRequest(id: string) {
		try {
			const updated = await claimMutation.mutateAsync(id)
			toast.success("Upload approved — send your quote next")
			setActiveTab("pending")
			setQuoteTarget(updated)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not approve upload")
		}
	}

	return (
		<>
			{showEnpIenDemo ? (
				<>
					<EnpIenLiveDemoPanel />
					<EnpSendQuoteDemoDialog />
					<EnpIenSessionApprovedCard />
				</>
			) : null}
			{showBookNotarizationActions && !isEnp ? (
				<>
					<PrincipalIenLiveDemoPanel />
					<PrincipalReviewQuoteDemoDialog />
					<PrincipalPayQuoteDemoDialog />
				</>
			) : null}
			{/*
			 * Which service, above which status.
			 *
			 * Hidden for a lawyer account, whose list is consultations and nothing else, and
			 * for anyone who has only ever asked for one of the two — a filter with one real
			 * option is furniture.
			 */}
			{showPurposeTabs ? (
				<div
					role="tablist"
					aria-label="Service"
					className="bg-muted/60 mb-3 inline-flex w-fit max-w-full flex-wrap gap-1 rounded-lg p-1"
				>
					{PURPOSE_TABS.map(t => (
						<button
							key={t.key}
							type="button"
							role="tab"
							aria-selected={purposeTab === t.key}
							onClick={() => setOwnPurposeTab(t.key)}
							className={cn(
								"rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
								purposeTab === t.key
									? "bg-background text-foreground shadow-sm"
									: "text-muted-foreground hover:text-foreground"
							)}
						>
							{t.label}
						</button>
					))}
				</div>
			) : null}
			<Tabs value={activeTab} onValueChange={v => setActiveTab(v as StatusTab)} className="w-full">
				{isEnp ? (
					<DocumentReviewDateFilterBar
						value={dateFilter}
						onChange={setDateFilter}
						className="mb-3"
					/>
				) : null}

				<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
					<div className="max-w-full min-w-0 grow">
						{/* Override TabsList fixed h-8 so wrapped status chips don’t collide. */}
						<TabsList className="hidden h-auto! w-fit max-w-full flex-wrap justify-start gap-1 group-data-horizontal/tabs:h-auto! sm:inline-flex">
							{visibleTabs.map(t => (
								<TabsTrigger
									key={t.key}
									value={t.key}
									id={
										t.key === "quote_sent" && showBookNotarizationActions && !isEnp
											? tourAnchors.principalQuotedTab
											: t.key === "approved" && showEnpIenDemo
												? tourAnchors.ienSessionApprovedTab
												: undefined
									}
									className="h-auto min-h-7 flex-none px-2.5 py-1"
								>
									{t.label}
									<Badge variant="secondary" className="ml-1.5 text-[10px]">
										{counts[t.key]}
									</Badge>
								</TabsTrigger>
							))}
						</TabsList>
						<DocumentReviewStatusMobileFilter
							activeTab={activeTab}
							counts={counts}
							tabs={visibleTabs}
							onChange={setActiveTab}
						/>
					</div>
					<div className="flex flex-wrap items-center justify-end gap-2 sm:ml-auto">
						{showBookNotarizationActions && !isEnp ? (
							<BookNotarizationPageActions
								purpose={purpose === "consultation" ? "consultation" : "notarization"}
							/>
						) : null}
						{isEnp && !consultationsOnly ? <EnpUploadForClientDialog /> : null}
						<div className="hidden sm:block">
							<DocumentReviewLayoutToggle layout={layout} onChange={handleLayoutChange} />
						</div>
					</div>
				</div>

				<TabsContent value={activeTab} className="pt-4">
					{listQuery.isLoading ? (
						<DocumentReviewRequestsSkeleton layout={renderLayout} />
					) : listQuery.isError ? (
						<div className="text-destructive text-sm">
							Could not load review requests. Please try again.
						</div>
					) : filtered.length === 0 ? (
						<div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
							{isEnp && dateFilter !== "all"
								? "No uploads match this date range."
								: activeTab === "open"
									? "No open uploads waiting for approval right now. Accepted quotes appear under Approved."
									: `No ${
											activeTab === "all"
												? ""
												: `${TAB_ORDER.find(t => t.key === activeTab)?.label?.toLowerCase() ?? activeTab} `
										}${
											// Under a service tab, say which one is empty — "no review requests yet"
											// on the Consultations tab reads as if the whole page were empty.
											purpose === "consultation"
												? "consultations"
												: purpose === "notarization"
													? "notarizations"
													: "review requests"
										} yet.`}
						</div>
					) : (
						<div
							className={
								renderLayout === "grid"
									? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
									: "flex flex-col gap-3"
							}
						>
							{filtered.map(r => (
								<DocumentReviewCard
									key={r.id}
									request={r}
									isEnp={isEnp}
									layout={renderLayout}
									onCancel={id => void cancelRequest(id)}
									cancelPending={cancelMutation.isPending && cancelMutation.variables === r.id}
									onApprove={id => void approveRequest(id)}
									approvePending={claimMutation.isPending && claimMutation.variables === r.id}
									onReviewQuote={setReviewQuoteTarget}
									onSendQuote={setQuoteTarget}
									onReject={setRejectTarget}
									onMessageClient={setMessageTarget}
								/>
							))}
						</div>
					)}
				</TabsContent>
			</Tabs>

			<SendReviewQuoteDialog
				request={quoteTarget}
				open={quoteTarget !== null}
				onOpenChange={open => !open && setQuoteTarget(null)}
				onSent={() => {
					setActiveTab("quote_sent")
				}}
			/>
			<DocumentReviewQuoteDialog
				request={reviewQuoteTarget}
				open={reviewQuoteTarget !== null}
				openPaymentInitially={reviewQuoteOpenPayment}
				onOpenChange={open => {
					if (!open) {
						setReviewQuoteTarget(null)
						setReviewQuoteOpenPayment(false)
					}
				}}
				onResponded={() => setActiveTab("approved")}
			/>
			<RejectReviewDialog
				request={rejectTarget}
				open={rejectTarget !== null}
				onOpenChange={open => !open && setRejectTarget(null)}
			/>
			<DmPeerChatSheet
				open={messageTarget !== null}
				onOpenChange={open => !open && setMessageTarget(null)}
				peerUserId={messageTarget?.clientId ?? null}
				peerName={messageTarget?.clientName ?? "Client"}
				contextLabel={messageTarget?.title}
			/>
		</>
	)
}

function DocumentReviewRequestsSkeleton({ layout }: { layout: DocumentReviewLayout }) {
	if (layout === "grid") {
		return (
			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
				{[0, 1, 2].map(index => (
					<Card key={index}>
						<CardContent className="space-y-3 py-4">
							<div className="flex items-center justify-between gap-3">
								<Skeleton className="h-6 w-20 rounded-full" />
								<Skeleton className="h-8 w-24 rounded-md" />
							</div>
							<Skeleton className="h-4 w-40 max-w-full" />
							<Skeleton className="h-3 w-full" />
							<Skeleton className="h-3 w-4/5" />
							<Skeleton className="h-16 w-full rounded-lg" />
							<div className="flex gap-2">
								<Skeleton className="h-8 w-24 rounded-md" />
								<Skeleton className="h-8 w-20 rounded-md" />
							</div>
						</CardContent>
					</Card>
				))}
			</div>
		)
	}

	return (
		<div className="flex flex-col gap-3">
			{[0, 1, 2].map(index => (
				<Card key={index}>
					<CardContent className="space-y-3 py-4">
						<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
							<div className="min-w-0 space-y-2">
								<div className="flex items-center gap-2">
									<Skeleton className="h-4 w-44 max-w-full" />
									<Skeleton className="h-6 w-20 rounded-full" />
								</div>
								<Skeleton className="h-3 w-72 max-w-full" />
								<Skeleton className="h-3 w-56 max-w-full" />
							</div>
							<div className="flex gap-2">
								<Skeleton className="h-8 w-24 rounded-md" />
								<Skeleton className="h-8 w-20 rounded-md" />
							</div>
						</div>
						<Skeleton className="h-16 w-full rounded-lg" />
					</CardContent>
				</Card>
			))}
		</div>
	)
}
