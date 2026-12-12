"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
	Cancel01Icon,
	FilterHorizontalFreeIcons,
	InboxDownloadIcon,
	Search01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "@/core/components/ui/input-group"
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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useBookingQuotePaymentReturnFromAltPayNet,
	type BookingQuotePaymentReturnSynced,
} from "@/features/appointments/api/appointments.hooks"
import {
	matchesPurposeTab,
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
import { NotarialCredentialsRequiredDialog } from "@/features/profile/components/notarial-credentials-required-dialog"
import { needsNotarialCredentialsForQuote } from "@/features/profile/lib/notarial-credentials-gate"

import {
	useCancelDocumentReviewRequestMutation,
	useClaimDocumentReviewRequestMutation,
	type DocumentReviewRequest,
} from "../api/document-review.hooks"
import { useScopedDocumentReviewRequests } from "../api/scoped-document-review-requests"
import {
	matchesDocumentReviewDateFilter,
	type DocumentReviewDateFilter,
} from "../lib/document-review-date-filter"
import { pageForReviewId } from "../lib/document-review-focus"
import {
	readDocumentReviewLayout,
	writeDocumentReviewLayout,
	type DocumentReviewLayout,
} from "../lib/document-review-layout"
import { clampPage, documentReviewPageSize } from "../lib/document-review-pagination"
import { matchesDocumentReviewSearch } from "../lib/document-review-search"
import { notifyPrincipalReviewAttention } from "../lib/notify-principal-review-attention"
import { subscribePrincipalReviewAttention } from "../lib/principal-review-approved-signal"
import {
	countSessionModeTabs,
	matchesSessionModeTab,
	SESSION_MODE_TABS,
	type SessionModeTab,
} from "../lib/review-session-mode-tabs"
import {
	countReviewStatusTabs,
	matchesReviewStatusTab,
	REVIEW_STATUS_TABS,
	type ReviewStatusTab,
} from "../lib/review-status-tabs"
import { sendQuoteHref } from "../lib/send-quote-href"
import { DocumentReviewCard } from "./document-review-card"
import { DocumentReviewDateFilterMenu } from "./document-review-date-filter"
import { DocumentReviewFilterTrigger } from "./document-review-filter-trigger"
import { DocumentReviewLayoutToggle } from "./document-review-layout-toggle"
import { DocumentReviewPagination } from "./document-review-pagination"
import { DocumentReviewQuoteDialog } from "./document-review-quote-dialog"
import { EnpUploadForClientDialog } from "./enp-upload-for-client-dialog"
import { PublicPoolCancelDialog, type PublicPoolCancelAction } from "./public-pool-cancel-dialog"
import { RejectReviewDialog } from "./reject-review-dialog"
import { appointmentPathAfterQuoteSent } from "../lib/appointment-path-after-quote-sent"
import { SendReviewQuoteDialog } from "./send-review-quote-dialog"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

type StatusTab = ReviewStatusTab

/** Tabs that mean "waiting on you, the notary". */
const NOTARY_ACTION_TABS = new Set<StatusTab>(["open", "pending"])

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
								<Badge variant="secondary" className="shrink-0 text-[0.625rem]">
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
	bothSides = false,
	purpose,
	statusTab,
	onStatusTabChange,
	layout: hostLayout,
	focusReviewId = null,
}: {
	showBookNotarizationActions?: boolean
	showEnpIenDemo?: boolean
	/** Show only the viewer's own uploads with principal actions, even when the viewer is an ENP. */
	asPrincipal?: boolean
	/**
	 * A notary's whole upload list: what clients sent them and what they sent other notaries.
	 * Each row gets the actions for the side the viewer is on.
	 */
	bothSides?: boolean
	/**
	 * Which service this list is for, when a tab has already chosen.
	 *
	 * The Notarizations and Consultations tabs mount this component with one each; left
	 * unset — the notary's own queue at /document-reviews — the list carries its own filter
	 * instead.
	 */
	purpose?: PurposeTab
	/**
	 * Status filter owned by the host page, so its stat cards can pick a filter. Left unset,
	 * the list keeps its own.
	 */
	statusTab?: StatusTab
	onStatusTabChange?: (tab: StatusTab) => void
	/**
	 * Card layout chosen on the host page. When set, the host also renders the upload button
	 * and the layout toggle, so the list leaves them out of its own toolbar.
	 */
	layout?: DocumentReviewLayout
	/** Appointments deep link: select this review in the list. */
	focusReviewId?: string | null
}) {
	const router = useRouter()
	const queryClient = useQueryClient()
	const isMobile = useIsMobile()
	const { profile, isEnp, consultationsOnly, isFirmEnp, listQuery, requests } =
		useScopedDocumentReviewRequests({ asPrincipal, bothSides })

	const cancelMutation = useCancelDocumentReviewRequestMutation()
	const claimMutation = useClaimDocumentReviewRequestMutation()

	const [ownActiveTab, setOwnActiveTab] = React.useState<StatusTab>("all")
	const activeTab = statusTab ?? ownActiveTab
	const setActiveTab = React.useCallback(
		(tab: StatusTab) => {
			setOwnActiveTab(tab)
			onStatusTabChange?.(tab)
		},
		[onStatusTabChange]
	)
	const purposeTab: PurposeTab = purpose ?? "all"
	const [sessionModeTab, setSessionModeTab] = React.useState<SessionModeTab>("all")
	const [quoteTarget, setQuoteTarget] = React.useState<DocumentReviewRequest | null>(null)
	const [credentialsGateOpen, setCredentialsGateOpen] = React.useState(false)
	const [reviewQuoteTarget, setReviewQuoteTarget] = React.useState<DocumentReviewRequest | null>(
		null
	)
	const [reviewQuoteOpenPayment, setReviewQuoteOpenPayment] = React.useState(false)
	const [rejectTarget, setRejectTarget] = React.useState<DocumentReviewRequest | null>(null)
	const [cancelTarget, setCancelTarget] = React.useState<DocumentReviewRequest | null>(null)
	const [messageTarget, setMessageTarget] = React.useState<DocumentReviewRequest | null>(null)
	const [dateFilter, setDateFilter] = React.useState<DocumentReviewDateFilter>("all")
	const [search, setSearch] = React.useState("")
	const deferredSearch = React.useDeferredValue(search)
	const [page, setPage] = React.useState(1)
	const [ownLayout, setLayout] = React.useState<DocumentReviewLayout>("list")
	const layout = hostLayout ?? ownLayout
	const hostOwnsToolbar = hostLayout !== undefined
	const renderLayout: DocumentReviewLayout = isMobile ? "list" : layout

	React.useEffect(() => {
		if (hostOwnsToolbar) return
		setLayout(readDocumentReviewLayout())
	}, [hostOwnsToolbar])

	React.useEffect(() => {
		if (!showBookNotarizationActions || isEnp) return
		return registerPrincipalIenDemoHandlers({
			switchToQuotedTab: () => setActiveTab("quote_sent"),
		})
	}, [showBookNotarizationActions, isEnp, setActiveTab])

	React.useEffect(() => {
		if (!showEnpIenDemo) return
		return registerSessionDemoHandlers({
			switchToApprovedTab: () => setActiveTab("ongoing"),
			navigateToQuicksign: () => router.push("/ien-session"),
		})
	}, [showEnpIenDemo, router, setActiveTab])

	function handleLayoutChange(next: DocumentReviewLayout) {
		setLayout(next)
		writeDocumentReviewLayout(next)
	}

	const dateScopedRequests = React.useMemo(() => {
		if (!isEnp || dateFilter === "all") return requests
		return requests.filter(r => matchesDocumentReviewDateFilter(r.createdAt, dateFilter))
	}, [requests, isEnp, dateFilter])

	const searchScopedRequests = React.useMemo(
		() => dateScopedRequests.filter(r => matchesDocumentReviewSearch(r, deferredSearch)),
		[dateScopedRequests, deferredSearch]
	)

	useBookingQuotePaymentReturnFromAltPayNet(
		React.useCallback(
			({ appointmentId, status }: BookingQuotePaymentReturnSynced) => {
				const match = requests.find(r => r.quoteAppointmentId === appointmentId)
				if (!match) return
				if (status.paid || match.status === "approved") {
					toast.success("Payment received — quote accepted")
					setActiveTab("ongoing")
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
			[requests, setActiveTab]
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
			if (payload.approvedByOtherEnp) {
				toast.info("This document was approved by another ENP", {
					id: `document-review-claimed-${payload.reviewRequestId}`,
					description: "Your document list has been refreshed.",
				})
			}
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
	// ENP: when a client accepts our quote, leave Available for Ongoing.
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
						setActiveTab(request.status === "quote_sent" ? "quote_sent" : "ongoing")
					},
				})
				continue
			}

			// ENP: client accepted our marketplace or directed quote.
			if (request.status !== "approved") continue
			if (previous !== "open" && previous !== "pending" && previous !== "quote_sent") continue
			if (!request.enpId || !profile?.id || request.enpId !== profile.id) continue

			// The site-wide payment toast announces it; here the list just moves to Ongoing.
			setActiveTab("ongoing")
		}
	}, [isEnp, listQuery.isLoading, profile?.id, requests, setActiveTab])

	React.useEffect(() => {
		if (isEnp) return
		return subscribePrincipalReviewAttention((_reviewRequestId, status) => {
			if (status === "quote_sent") setActiveTab("quote_sent")
			else if (status === "approved") setActiveTab("ongoing")
			else setActiveTab("all")
		})
	}, [isEnp, setActiveTab])

	// Service first, then status: the status counts have to describe the list you are looking
	// at, not the one you would see if you switched service.
	const purposeScopedRequests = React.useMemo(
		() => searchScopedRequests.filter(r => matchesPurposeTab(r, purposeTab)),
		[searchScopedRequests, purposeTab]
	)

	const sessionModeCounts = React.useMemo(
		() => countSessionModeTabs(purposeScopedRequests),
		[purposeScopedRequests]
	)

	const modeScopedRequests = React.useMemo(
		() => purposeScopedRequests.filter(r => matchesSessionModeTab(r, sessionModeTab)),
		[purposeScopedRequests, sessionModeTab]
	)

	// On a two-sided list the viewer's own uploads are waiting on someone else, so they stay
	// out of the tabs that mean "waiting on you" — Available / Accepted.
	const isOwnUpload = React.useCallback(
		(r: DocumentReviewRequest) => bothSides && r.clientId === profile?.id,
		[bothSides, profile?.id]
	)
	const matchesTab = React.useCallback(
		(r: DocumentReviewRequest, tab: StatusTab) =>
			!(isOwnUpload(r) && NOTARY_ACTION_TABS.has(tab)) && matchesReviewStatusTab(r, tab),
		[isOwnUpload]
	)

	const counts = React.useMemo(() => {
		const all = countReviewStatusTabs(modeScopedRequests)
		if (!bothSides) return all
		const theirs = countReviewStatusTabs(modeScopedRequests.filter(r => !isOwnUpload(r)))
		return {
			...all,
			open: theirs.open,
			pending: theirs.pending,
		}
	}, [bothSides, isOwnUpload, modeScopedRequests])

	const visibleTabs = React.useMemo(
		() =>
			REVIEW_STATUS_TABS.filter(t => {
				if (t.enpOnly && !isEnp) return false
				if (t.key === "open" && isFirmEnp) return false
				return true
			}),
		[isEnp, isFirmEnp]
	)

	React.useEffect(() => {
		if (isFirmEnp && activeTab === "open") setActiveTab("all")
	}, [isFirmEnp, activeTab, setActiveTab])

	// A lawyer's list is consultations only, and every consultation is remote.
	const showSessionModeTabs = !consultationsOnly

	const filtered = React.useMemo(
		() => modeScopedRequests.filter(r => matchesTab(r, activeTab)),
		[modeScopedRequests, activeTab, matchesTab]
	)

	// Available / Accepted uploads that came in today — the ones most worth answering first.
	// Counted before the date and search filters so the shortcut keeps its number while the
	// notary narrows the list some other way.
	const needsActionTodayCount = React.useMemo(() => {
		if (!isEnp) return 0
		return requests.filter(
			r =>
				matchesPurposeTab(r, purposeTab) &&
				matchesSessionModeTab(r, sessionModeTab) &&
				(matchesTab(r, "open") || matchesTab(r, "pending")) &&
				matchesDocumentReviewDateFilter(r.createdAt, "today")
		).length
	}, [isEnp, matchesTab, purposeTab, requests, sessionModeTab])
	const showingTodaysNeedsAction =
		(activeTab === "open" || activeTab === "pending") && dateFilter === "today"

	function toggleTodaysNeedsAction() {
		if (showingTodaysNeedsAction) {
			setActiveTab("all")
			setDateFilter("all")
			return
		}
		setActiveTab("open")
		setDateFilter("today")
	}

	const hasNarrowingFilters =
		search.trim() !== "" || dateFilter !== "all" || activeTab !== "all" || sessionModeTab !== "all"

	function clearFilters() {
		setSearch("")
		setDateFilter("all")
		setActiveTab("all")
		setSessionModeTab("all")
	}

	const pageSize = documentReviewPageSize(renderLayout)
	const currentPage = clampPage(page, filtered.length, pageSize)
	const pageItems = React.useMemo(
		() => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
		[filtered, currentPage, pageSize]
	)

	const normalizedFocusId = focusReviewId?.trim() || null
	const focusAppliedRef = React.useRef<string | null>(null)

	const openSendQuote = React.useCallback(
		(request: DocumentReviewRequest) => {
			// RON-192: a CTC is quoted (fee only) once approved; never before, never as a booking.
			if (request.ctc && request.ctc.stage !== "approved_awaiting_payment") return
			if (needsNotarialCredentialsForQuote(profile, request.appointmentPurpose)) {
				setCredentialsGateOpen(true)
				return
			}
			// The CTC fee-only quote stays a dialog; bookings open the Send quote page.
			if (request.ctc) {
				setQuoteTarget(request)
				return
			}
			router.push(sendQuoteHref(request.id) as Route)
		},
		[profile, router]
	)

	// A new filter is a new list: start it from the top. A review deep link applies its
	// own page first, so this reset does not wipe that jump before the row is found.
	React.useEffect(() => {
		if (normalizedFocusId && focusAppliedRef.current !== normalizedFocusId) return
		setPage(1)
	}, [
		activeTab,
		purposeTab,
		sessionModeTab,
		dateFilter,
		deferredSearch,
		renderLayout,
		normalizedFocusId,
	])

	React.useEffect(() => {
		if (!normalizedFocusId || listQuery.isLoading) return
		if (focusAppliedRef.current === normalizedFocusId) return
		const request = requests.find(item => item.id === normalizedFocusId)
		if (!request) return

		const filtersHideIt =
			dateFilter !== "all" ||
			search.trim() !== "" ||
			sessionModeTab !== "all" ||
			!matchesTab(request, activeTab)
		if (filtersHideIt) {
			if (dateFilter !== "all") setDateFilter("all")
			if (search.trim() !== "") setSearch("")
			if (sessionModeTab !== "all") setSessionModeTab("all")
			if (!matchesTab(request, activeTab)) setActiveTab("all")
			return
		}

		const targetPage = pageForReviewId(
			filtered.map(item => item.id),
			normalizedFocusId,
			pageSize
		)
		if (targetPage === null) return
		focusAppliedRef.current = normalizedFocusId
		setPage(targetPage)
		// Unclaimed open-pool uploads claim from Available Documents only — never auto-open Send quote.
		if (isEnp && !(request.status === "open" && !request.enpId)) {
			openSendQuote(request)
		}
	}, [
		activeTab,
		dateFilter,
		filtered,
		isEnp,
		listQuery.isLoading,
		matchesTab,
		normalizedFocusId,
		openSendQuote,
		pageSize,
		requests,
		search,
		sessionModeTab,
		setActiveTab,
	])

	const listTopRef = React.useRef<HTMLDivElement>(null)
	const scrolledFocusRef = React.useRef<string | null>(null)
	React.useEffect(() => {
		if (!normalizedFocusId || scrolledFocusRef.current === normalizedFocusId) return
		if (!pageItems.some(item => item.id === normalizedFocusId)) return
		const element = document.getElementById(`document-review-${normalizedFocusId}`)
		if (!element) return
		scrolledFocusRef.current = normalizedFocusId
		element.scrollIntoView?.({ block: "center" })
	}, [normalizedFocusId, pageItems])

	function goToPage(next: number) {
		setPage(next)
		listTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
	}

	async function cancelRequest(id: string, poolAction?: PublicPoolCancelAction) {
		try {
			const updated = await cancelMutation.mutateAsync({ id, poolAction })
			if (poolAction === "return_to_pool") {
				toast.success("Upload is available in the public pool")
				setCancelTarget(null)
			} else if (poolAction === "cancel_completely") {
				toast.success("Upload cancelled completely")
				setCancelTarget(null)
			} else {
				toast.success(
					updated.status === "open"
						? "Cancelled — upload returned to the open pool for other notaries"
						: "Request cancelled"
				)
			}
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Cancellation failed")
		}
	}

	function beginCancelRequest(id: string) {
		const target = requests.find(request => request.id === id)
		if (target && !target.directEnpUserId && target.initiatedBy !== "enp") {
			setCancelTarget(target)
			return
		}
		void cancelRequest(id)
	}

	async function approveRequest(id: string) {
		try {
			const updated = await claimMutation.mutateAsync(id)
			toast.success("Upload approved — send your quote next")
			setActiveTab("pending")
			openSendQuote(updated)
		} catch (e) {
			// oRPC fetch errors bury the server message under data.body; raw
			// e.message rendered as a generic failure.
			toast.error(getOrpcMutationErrorMessage(e, "Could not approve upload"))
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
			<Tabs
				value={activeTab}
				onValueChange={v => setActiveTab(v as StatusTab)}
				className="w-full gap-3"
			>
				<div ref={listTopRef} className="flex scroll-mt-20 flex-wrap items-center gap-2">
					<DocumentReviewSearchField value={search} onChange={setSearch} />
					{showSessionModeTabs ? (
						<DropdownMenu>
							<DropdownMenuTrigger
								render={
									<DocumentReviewFilterTrigger
										label="Type"
										value={SESSION_MODE_TABS.find(t => t.key === sessionModeTab)?.label ?? "All"}
										active={sessionModeTab !== "all"}
									/>
								}
							/>
							<DropdownMenuContent className="w-48">
								<DropdownMenuRadioGroup
									value={sessionModeTab}
									onValueChange={v => setSessionModeTab(v as SessionModeTab)}
								>
									{SESSION_MODE_TABS.map(t => (
										<DropdownMenuRadioItem key={t.key} value={t.key} className="gap-2 py-1.5">
											<span className="flex-1">{t.key === "all" ? "All types" : t.label}</span>
											<span className="text-muted-foreground text-xs tabular-nums">
												{sessionModeCounts[t.key]}
											</span>
										</DropdownMenuRadioItem>
									))}
								</DropdownMenuRadioGroup>
							</DropdownMenuContent>
						</DropdownMenu>
					) : null}
					{isEnp ? (
						<DocumentReviewDateFilterMenu value={dateFilter} onChange={setDateFilter} />
					) : null}
					{isEnp && needsActionTodayCount > 0 ? (
						<button
							type="button"
							aria-pressed={showingTodaysNeedsAction}
							title="Available or accepted uploads that came in today"
							onClick={toggleTodaysNeedsAction}
							className={cn(
								"focus-visible:ring-ring/50 inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px]",
								showingTodaysNeedsAction
									? "shadow-xs border-amber-500 bg-amber-500 text-white dark:border-amber-500 dark:bg-amber-500"
									: "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
							)}
						>
							<HugeiconsIcon icon={InboxDownloadIcon} className="size-4" strokeWidth={2} />
							New today
							<span
								className={cn(
									"inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[0.6875rem] font-semibold tabular-nums leading-5",
									showingTodaysNeedsAction ? "bg-white/25 text-white" : "bg-amber-500 text-white"
								)}
							>
								{needsActionTodayCount}
							</span>
						</button>
					) : null}
					{hasNarrowingFilters ? (
						<Button
							variant="ghost"
							size="sm"
							onClick={clearFilters}
							className="text-muted-foreground"
						>
							Clear filters
						</Button>
					) : null}
				</div>

				<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
					<div className="min-w-0 max-w-full">
						{/* Override TabsList fixed h-8 so wrapped status chips don’t collide. */}
						<TabsList className="border-border bg-card h-auto! group-data-horizontal/tabs:h-auto! hidden w-fit max-w-full flex-wrap justify-start gap-0.5 rounded-xl border p-1 sm:inline-flex">
							{visibleTabs.map(t => (
								<TabsTrigger
									key={t.key}
									value={t.key}
									id={
										t.key === "quote_sent" && showBookNotarizationActions && !isEnp
											? tourAnchors.principalQuotedTab
											: t.key === "ongoing" && showEnpIenDemo
												? tourAnchors.ienSessionApprovedTab
												: undefined
									}
									className={cn(
										"group/status data-active:border-transparent! data-active:shadow-none! h-auto min-h-8 flex-none gap-2 rounded-lg px-3 py-1",
										t.key === "open" || t.key === "pending"
											? "data-active:bg-amber-500! data-active:text-white! text-amber-800 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/10"
											: "data-active:bg-primary/10! data-active:text-primary!"
									)}
								>
									{(t.key === "open" && counts.open > 0) ||
									(t.key === "pending" && counts.pending > 0) ? (
										<span className="relative flex size-2" aria-hidden>
											<span className="group-data-active/status:bg-white absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-75 motion-reduce:animate-none" />
											<span className="group-data-active/status:bg-white relative inline-flex size-2 rounded-full bg-amber-500" />
										</span>
									) : null}
									{t.label}
									<span
										className={cn(
											"inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[0.625rem] font-semibold tabular-nums leading-4",
											(t.key === "open" && counts.open > 0) ||
												(t.key === "pending" && counts.pending > 0)
												? "group-data-active/status:bg-white/25 bg-amber-500 text-white"
												: "bg-muted text-muted-foreground group-data-active/status:bg-primary/15 group-data-active/status:text-primary"
										)}
									>
										{counts[t.key]}
									</span>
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
					{(showBookNotarizationActions && (!isEnp || bothSides)) || !hostOwnsToolbar ? (
						<div className="flex flex-wrap items-center justify-end gap-2 sm:ml-auto">
							{showBookNotarizationActions && (!isEnp || bothSides) ? (
								<BookNotarizationPageActions
									purpose={purpose === "consultation" ? "consultation" : "notarization"}
									label={isEnp ? "Upload for yourself" : undefined}
								/>
							) : null}
							{isEnp &&
							!consultationsOnly &&
							(bothSides || !hostOwnsToolbar) ? (
								<EnpUploadForClientDialog />
							) : null}
							{!hostOwnsToolbar ? (
								<div className="hidden sm:block">
									<DocumentReviewLayoutToggle layout={layout} onChange={handleLayoutChange} />
								</div>
							) : null}
						</div>
					) : null}
				</div>

				<TabsContent value={activeTab} className="pt-1">
					{listQuery.isLoading ? (
						<DocumentReviewRequestsSkeleton layout={renderLayout} />
					) : listQuery.isError ? (
						<div className="text-destructive text-sm">
							Could not load review requests. Please try again.
						</div>
					) : filtered.length === 0 ? (
						<div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
							{deferredSearch.trim() ? (
								`No uploads match “${deferredSearch.trim()}”.`
							) : isEnp && dateFilter !== "all" ? (
								"No uploads match this date range."
							) : activeTab === "open" && isEnp ? (
								<>
									Open-pool uploads are in{" "}
									<Link href="/available-documents" className="text-foreground underline">
										Available Documents
									</Link>
									.
								</>
							) : activeTab === "open" ? (
								"No available uploads right now. Claimed work appears under Accepted; paid bookings under Ongoing."
							) : (
								`No ${
									activeTab === "all"
										? ""
										: `${REVIEW_STATUS_TABS.find(t => t.key === activeTab)?.label?.toLowerCase() ?? activeTab} `
								}${
									// Under a service tab, say which one is empty — "no review requests yet"
									// on the Consultations tab reads as if the whole page were empty.
									purpose === "consultation"
										? "consultations"
										: purpose === "notarization"
											? "notarizations"
											: "review requests"
								} yet.`
							)}
						</div>
					) : (
						<>
							<div
								className={
									renderLayout === "grid"
										? "grid gap-4 md:grid-cols-2 xl:grid-cols-3"
										: "flex flex-col gap-3"
								}
							>
								{pageItems.map(r => {
									const focused = normalizedFocusId === r.id
									return (
										<div
											key={r.id}
											id={focused ? `document-review-${r.id}` : undefined}
											data-focused={focused ? "true" : undefined}
											className={cn(
												"scroll-mt-24",
												focused && "ring-primary rounded-xl ring-2 ring-offset-2"
											)}
										>
											<DocumentReviewCard
												request={r}
												isEnp={isEnp && !isOwnUpload(r)}
												layout={renderLayout}
												onCancel={id => beginCancelRequest(id)}
												cancelPending={
													cancelMutation.isPending && cancelMutation.variables?.id === r.id
												}
												onApprove={id => void approveRequest(id)}
												approvePending={claimMutation.isPending && claimMutation.variables === r.id}
												onReviewQuote={setReviewQuoteTarget}
												onSendQuote={openSendQuote}
												onReject={setRejectTarget}
												onMessageClient={setMessageTarget}
												viewerUserId={profile?.id ?? null}
											/>
										</div>
									)
								})}
							</div>
							<DocumentReviewPagination
								page={currentPage}
								pageSize={pageSize}
								total={filtered.length}
								onPageChange={goToPage}
							/>
						</>
					)}
				</TabsContent>
			</Tabs>

			<SendReviewQuoteDialog
				request={quoteTarget}
				open={quoteTarget !== null}
				onOpenChange={open => !open && setQuoteTarget(null)}
				onSent={sent => {
					const appointmentPath = appointmentPathAfterQuoteSent(sent.quoteAppointmentId)
					if (appointmentPath) {
						router.push(appointmentPath as Route)
						return
					}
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
				onResponded={() => setActiveTab("ongoing")}
			/>
			<PublicPoolCancelDialog
				open={cancelTarget !== null}
				onOpenChange={open => !open && setCancelTarget(null)}
				hasAssignedEnp={Boolean(cancelTarget?.enpId)}
				pending={cancelMutation.isPending}
				onConfirm={poolAction => {
					if (cancelTarget) void cancelRequest(cancelTarget.id, poolAction)
				}}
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
			{profile ? (
				<NotarialCredentialsRequiredDialog
					open={credentialsGateOpen}
					onOpenChange={setCredentialsGateOpen}
					profile={profile}
				/>
			) : null}
		</>
	)
}

function DocumentReviewSearchField({
	value,
	onChange,
}: {
	value: string
	onChange: (value: string) => void
}) {
	return (
		<InputGroup className="bg-card h-10 w-full rounded-xl sm:w-auto sm:min-w-64 sm:max-w-md sm:flex-1">
			<InputGroupAddon aria-hidden>
				<HugeiconsIcon icon={Search01Icon} className="size-4" />
			</InputGroupAddon>
			<InputGroupInput
				type="search"
				value={value}
				onChange={event => onChange(event.target.value)}
				onKeyDown={event => {
					if (event.key === "Escape") onChange("")
				}}
				placeholder="Search client or document…"
				aria-label="Search by client or document name"
				className="[&::-webkit-search-cancel-button]:hidden"
			/>
			{value ? (
				<InputGroupAddon align="inline-end">
					<InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => onChange("")}>
						<HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
					</InputGroupButton>
				</InputGroupAddon>
			) : null}
		</InputGroup>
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
