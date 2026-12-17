"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter, useSearchParams } from "next/navigation"
import { FilterHorizontalIcon, MoreVerticalIcon, Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	availableDocumentQuoteWindowOpen,
	availableDocumentUploadedAt,
	matchesAvailableDocumentCategory,
	PH_NOTARIAL_DOCUMENT_TYPES,
	type AvailableDocument,
	type AvailableDocumentCategoryFilter,
	type AvailableDocumentFile,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { EmptyState, ErrorState, LoadingState } from "@/core/components/shared-states"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { appointmentReviewHref } from "@/features/appointments/lib/appointment-review-link"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useClaimDocumentReviewRequestMutation } from "@/features/document-review/api/document-review.hooks"
import { EnpReviewDocumentDialog } from "@/features/document-review/components/enp-review-document-dialog"
import { MarketplaceOfferCountdown } from "@/features/document-review/components/marketplace-offer-countdown"
import {
	matchesDocumentReviewDateFilter,
	type DocumentReviewDatePreset,
} from "@/features/document-review/lib/document-review-date-filter"
import { pageWindow } from "@/features/document-review/lib/document-review-pagination"
import { DmPeerChatSheet } from "@/features/messages/components/dm-peer-chat-sheet"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"
import {
	isConsultationOnlyAccount,
	isConsultationOnlyPurpose,
} from "@/features/profile/lib/account-role-badge"
import { useDocumentReviewQreditPreview } from "@/features/tokens/components/enp-session-qredit-estimate"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

import {
	useAvailableDocumentsQuery,
	useInvalidateAvailableDocuments,
} from "../api/available-documents.hooks"
import { availableDocumentReviewTarget } from "../lib/available-document-review-target"
import {
	AVAILABLE_DOCUMENT_PAGE_SIZES,
	availableDocumentPageCount,
	clampAvailableDocumentPage,
	DEFAULT_AVAILABLE_DOCUMENT_PAGE_SIZE,
	isAvailableDocumentPageSize,
	sliceAvailableDocumentPage,
	type AvailableDocumentPageSize,
} from "../lib/available-documents-pagination"
import {
	availableDocumentCategoryShortLabel,
	availableDocumentChatLabel,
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

function AvailableDocumentClaimMenuItem({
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
					? `You need ${formatQreditsLabel(qreditGateQ.shortfall)} more before you can proceed. Check your Qredits on Profile.`
					: undefined
	const disabled =
		pending ||
		Boolean(reclaimMinutes) ||
		row.alreadyApprovedByViewer ||
		row.viewerBusyWithExclusiveUpload ||
		qreditBlocked

	return (
		<DropdownMenuItem
			disabled={disabled}
			title={title}
			onClick={() => onClaim(row.reviewRequestId)}
		>
			{pending ? "Approving…" : "Approve"}
		</DropdownMenuItem>
	)
}

function AvailableDocumentRowActions({
	row,
	claimPending,
	reviewPendingKey,
	nowMs,
	onReview,
	onQChat,
	onClaim,
}: {
	row: AvailableDocument
	claimPending: boolean
	reviewPendingKey: string | null
	nowMs: number
	onReview: (document: AvailableDocumentFile) => void
	onQChat: () => void
	onClaim: (reviewRequestId: string) => void
}) {
	const documents = row.documents
	const singleDocument = documents.length === 1 ? documents[0] : null
	const reviewPending =
		reviewPendingKey !== null && reviewPendingKey.startsWith(`${row.reviewRequestId}:`)

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="relative size-9 shrink-0 rounded-lg"
						aria-label="Actions"
					/>
				}
			>
				<HugeiconsIcon icon={MoreVerticalIcon} className="size-4" aria-hidden />
				<DmPeerUnreadBadge peerUserId={row.clientId} />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="min-w-44">
				{singleDocument ? (
					<DropdownMenuItem disabled={reviewPending} onClick={() => onReview(singleDocument)}>
						{reviewPending ? "Opening…" : "Review"}
					</DropdownMenuItem>
				) : (
					<DropdownMenuSub>
						<DropdownMenuSubTrigger disabled={reviewPending}>
							{reviewPending ? "Opening…" : "Review"}
						</DropdownMenuSubTrigger>
						<DropdownMenuSubContent className="min-w-44">
							{documents.map(document => {
								const pending =
									reviewPendingKey === `${row.reviewRequestId}:${document.documentKey}`
								return (
									<DropdownMenuItem
										key={document.documentKey}
										disabled={pending}
										onClick={() => onReview(document)}
									>
										{pending ? "Opening…" : document.documentName}
									</DropdownMenuItem>
								)
							})}
						</DropdownMenuSubContent>
					</DropdownMenuSub>
				)}
				<DropdownMenuItem onClick={onQChat}>QChat</DropdownMenuItem>
				<AvailableDocumentClaimMenuItem
					row={row}
					pending={claimPending}
					nowMs={nowMs}
					onClaim={onClaim}
				/>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}

const actionCellClass =
	"sticky right-0 z-10 bg-background w-14 whitespace-nowrap shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]"

/** Text columns stay inside their fixed-layout width instead of painting over the next cell. */
const textCellClass = "max-w-0 min-w-0 whitespace-normal break-words"

function withSlashBreaks(value: string) {
	const parts = value.split("/")
	if (parts.length < 2) return value
	return parts.map((part, index) => (
		<React.Fragment key={`${part}-${index}`}>
			{index > 0 ? "/" : null}
			{part}
			{index < parts.length - 1 ? <wbr /> : null}
		</React.Fragment>
	))
}

export function AvailableDocumentsContent() {
	const router = useRouter()
	const searchParams = useSearchParams()
	const highlightedReviewId = searchParams.get("review")?.trim() || null
	const profileQ = useAuthProfileMeQuery()
	const consultationsOnly = isConsultationOnlyAccount(profileQ.data)
	const documentsQ = useAvailableDocumentsQuery()
	const invalidate = useInvalidateAvailableDocuments()
	const claimMutation = useClaimDocumentReviewRequestMutation()
	const [reviewTarget, setReviewTarget] = React.useState<{
		reviewRequestId: string
		clientName: string
		target: { fileObjectId: string; displayName: string | null }
	} | null>(null)
	const [reviewPendingKey, setReviewPendingKey] = React.useState<string | null>(null)
	const [chatTarget, setChatTarget] = React.useState<AvailableDocument | null>(null)
	const [filter, setFilter] = React.useState<AvailableDocumentCategoryFilter>("all")
	const [filtersOpen, setFiltersOpen] = React.useState(false)
	const [date, setDate] = React.useState<DocumentReviewDatePreset>("all")
	const [search, setSearch] = React.useState("")
	const activeFilterCount = Number(filter !== "all") + Number(date !== "all")
	const [page, setPage] = React.useState(1)
	const [pageSize, setPageSize] = React.useState<AvailableDocumentPageSize>(
		DEFAULT_AVAILABLE_DOCUMENT_PAGE_SIZE
	)
	const [nowMs, setNowMs] = React.useState(() => Date.now())

	React.useEffect(() => {
		const offOpen = subscribeQlegalEvent("document-review:open", () => invalidate())
		const offUpdated = subscribeQlegalEvent("document-review:updated", payload => {
			invalidate()
			if (payload.approvedByOtherEnp) {
				toast.info("This document was approved by another ENP", {
					id: `document-review-claimed-${payload.reviewRequestId}`,
					description: "The available documents list has been refreshed.",
				})
			}
		})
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

	const visibleRows = React.useMemo(() => {
		const query = search.trim().toLocaleLowerCase()
		return openRows.filter(
			row =>
				matchesAvailableDocumentCategory(row, filter) &&
				matchesDocumentReviewDateFilter(availableDocumentUploadedAt(row), date) &&
				(!query ||
					[
						row.clientName,
						row.reviewRequestId,
						formatUploadedAt(availableDocumentUploadedAt(row)),
						...row.documents.flatMap(document => [
							document.documentName,
							availableDocumentTypeLabel(document),
						]),
					].some(value => value.toLocaleLowerCase().includes(query)))
		)
	}, [date, filter, openRows, search])
	const safePage = clampAvailableDocumentPage(page, visibleRows.length, pageSize)
	const pageRows = React.useMemo(
		() => sliceAvailableDocumentPage(visibleRows, safePage, pageSize),
		[pageSize, safePage, visibleRows]
	)
	const totalPages = availableDocumentPageCount(visibleRows.length, pageSize)

	React.useEffect(() => {
		if (page !== safePage) setPage(safePage)
	}, [page, safePage])

	const highlightAppliedRef = React.useRef<string | null>(null)
	const highlightRefetchAttemptedRef = React.useRef<string | null>(null)
	const documentsLoading = documentsQ.isLoading || documentsQ.isFetching
	const refetchDocuments = documentsQ.refetch
	React.useEffect(() => {
		if (!highlightedReviewId) return
		if (highlightAppliedRef.current === highlightedReviewId) return
		if (documentsLoading) return

		const index = visibleRows.findIndex(row => row.reviewRequestId === highlightedReviewId)
		if (index >= 0) {
			highlightAppliedRef.current = highlightedReviewId
			const target = Math.floor(index / pageSize) + 1
			if (target !== page) setPage(target)
			return
		}

		// Toast / desktop-notification Open keeps local filters; clear them so the row can show.
		const inSource = sourceRows.some(row => row.reviewRequestId === highlightedReviewId)
		const inOpen = openRows.some(row => row.reviewRequestId === highlightedReviewId)
		if (inOpen && (filter !== "all" || date !== "all" || search.trim() !== "")) {
			if (filter !== "all") setFilter("all")
			if (date !== "all") setDate("all")
			if (search.trim() !== "") setSearch("")
			return
		}

		// Background-tab uploads often land before this page's cache refreshes.
		if (!inSource && highlightRefetchAttemptedRef.current !== highlightedReviewId) {
			highlightRefetchAttemptedRef.current = highlightedReviewId
			void refetchDocuments()
		}
	}, [
		date,
		documentsLoading,
		filter,
		highlightedReviewId,
		openRows,
		page,
		pageSize,
		refetchDocuments,
		search,
		sourceRows,
		visibleRows,
	])

	const scrolledHighlightRef = React.useRef<string | null>(null)
	React.useEffect(() => {
		if (!highlightedReviewId || scrolledHighlightRef.current === highlightedReviewId) return
		const element = document.getElementById(`available-document-${highlightedReviewId}`)
		if (!element) return
		scrolledHighlightRef.current = highlightedReviewId
		element.scrollIntoView?.({ block: "center" })
	}, [highlightedReviewId, pageRows])

	function selectCategory(next: AvailableDocumentCategoryFilter) {
		setFilter(next)
		setPage(1)
	}

	function selectPageSize(next: AvailableDocumentPageSize) {
		setPageSize(next)
		setPage(1)
	}

	async function reviewDocument(row: AvailableDocument, document: AvailableDocumentFile) {
		const key = `${row.reviewRequestId}:${document.documentKey}`
		setReviewPendingKey(key)
		try {
			const request = (await (
				orpcClient as {
					documentReviewRequest: {
						get: (input: { id: string }) => Promise<DocumentReviewRequest>
					}
				}
			).documentReviewRequest.get({ id: row.reviewRequestId })) as DocumentReviewRequest
			const target = availableDocumentReviewTarget(request.files, document, request.signingMode)
			if (!target) {
				toast.error("Could not open this document")
				return
			}
			setReviewTarget({
				reviewRequestId: row.reviewRequestId,
				clientName: row.clientName,
				target,
			})
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not open this document"))
		} finally {
			setReviewPendingKey(null)
		}
	}

	function openQChat(row: AvailableDocument) {
		setChatTarget(row)
	}

	async function claimRequest(reviewRequestId: string) {
		try {
			await claimMutation.mutateAsync(reviewRequestId)
			toast.success("Upload approved — send your quote next")
			invalidate()
			router.push(appointmentReviewHref(reviewRequestId) as Route)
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
		<div className="dark:text-foreground space-y-4 text-[#0b2a68]">
			<div className="flex flex-wrap items-center gap-2">
				<Button
					type="button"
					variant="outline"
					className="dark:text-foreground dark:hover:text-foreground h-10 rounded-xl text-[#0b2a68] hover:text-[#0b2a68]"
					onClick={() => setFiltersOpen(true)}
				>
					<HugeiconsIcon icon={FilterHorizontalIcon} className="size-4" aria-hidden />
					Filters
					{activeFilterCount > 0 ? (
						<span className="bg-primary/10 text-primary rounded-full px-1.5 text-xs tabular-nums">
							{activeFilterCount}
						</span>
					) : null}
				</Button>
				<label className="relative min-w-0 grow basis-52">
					<span className="sr-only">Search available documents</span>
					<input
						type="search"
						value={search}
						onChange={event => {
							setSearch(event.target.value)
							setPage(1)
						}}
						placeholder="Search by document name, client, date, or reference..."
						className="border-border bg-card dark:text-foreground placeholder:text-muted-foreground focus-visible:ring-ring h-10 w-full rounded-xl border pr-3 pl-10 text-sm text-[#0b2a68] outline-none focus-visible:ring-2"
					/>
					<HugeiconsIcon
						icon={Search01Icon}
						className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
						aria-hidden
					/>
				</label>
			</div>
			<Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
				<DialogContent className="dark:text-foreground max-h-[85dvh] overflow-y-auto text-[#0b2a68] sm:max-w-lg">
					<DialogHeader>
						<DialogTitle>Filter available documents</DialogTitle>
						<DialogDescription>
							Choose filters to narrow your available documents. Changes apply immediately.
						</DialogDescription>
					</DialogHeader>
					<div className="grid gap-4 sm:grid-cols-2">
						<Select
							value={date}
							onValueChange={value => {
								if (value) {
									setDate(value as DocumentReviewDatePreset)
									setPage(1)
								}
							}}
						>
							<SelectTrigger aria-label="Upload date" className="bg-card h-10 w-full rounded-xl">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All Dates</SelectItem>
								<SelectItem value="today">Today</SelectItem>
								<SelectItem value="yesterday">Yesterday</SelectItem>
								<SelectItem value="week">Past week</SelectItem>
							</SelectContent>
						</Select>
						<Select
							value={filter}
							onValueChange={value => {
								if (value) selectCategory(value as AvailableDocumentCategoryFilter)
							}}
						>
							<SelectTrigger aria-label="Document type" className="bg-card h-10 w-full rounded-xl">
								<SelectValue>
									{filter === "all"
										? "All Document Types"
										: availableDocumentCategoryShortLabel(filter)}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All Document Types</SelectItem>
								{PH_NOTARIAL_DOCUMENT_TYPES.map(category => (
									<SelectItem key={category} value={category}>
										{availableDocumentCategoryShortLabel(category)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<div className="flex items-center justify-between gap-3 border-t pt-4">
						<Button
							type="button"
							variant="outline"
							onClick={() => {
								selectCategory("all")
								setDate("all")
								setSearch("")
							}}
						>
							Reset filters
						</Button>
						<Button type="button" onClick={() => setFiltersOpen(false)}>
							Done
						</Button>
					</div>
				</DialogContent>
			</Dialog>

			{visibleRows.length === 0 ? (
				<EmptyState
					title={
						search.trim() || date !== "all"
							? "No documents match your filters"
							: "No documents in this category"
					}
					message={
						search.trim() || date !== "all"
							? "Try another search or reset filters to see more available documents."
							: filter === "all"
								? "Client uploads in the open pool show up here for up to 24 hours. Claimed requests, expired uploads, and closed quote windows leave this list."
								: `No ${availableDocumentCategoryShortLabel(filter)} documents are open for quotes.`
					}
				/>
			) : (
				<div className="border-border overflow-hidden rounded-lg border">
					<Table className="min-w-[40rem] xl:w-full xl:min-w-0 xl:table-fixed">
						<TableHeader>
							<TableRow>
								<TableHead>Document type</TableHead>
								<TableHead>Document name</TableHead>
								<TableHead>Uploaded</TableHead>
								<TableHead>Uploaded by</TableHead>
								<TableHead>Status</TableHead>
								<TableHead className={actionCellClass}>Action</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{pageRows.flatMap(row => {
								const documents = row.documents
								const span = documents.length
								const pending =
									claimMutation.isPending && claimMutation.variables === row.reviewRequestId
								const highlighted = highlightedReviewId === row.reviewRequestId
								return documents.map((document, index) => {
									const typeLabel = availableDocumentTypeLabel(document)
									const isGroupContinuation = span > 1 && index < span - 1
									return (
										<TableRow
											key={`${row.reviewRequestId}:${document.documentKey}`}
											id={
												highlighted && index === 0
													? `available-document-${row.reviewRequestId}`
													: undefined
											}
											data-state={highlighted ? "selected" : undefined}
											className={cn(
												highlighted && "ring-primary ring-2 ring-inset",
												isGroupContinuation && "border-border/40"
											)}
										>
											<TableCell className={cn(textCellClass, "align-top")} title={typeLabel}>
												{withSlashBreaks(typeLabel)}
											</TableCell>
											<TableCell
												className={cn(textCellClass, "align-top font-medium")}
												title={document.documentName}
											>
												{document.documentName}
											</TableCell>
											{index === 0 ? (
												<>
													<TableCell className={cn(textCellClass, "align-top")} rowSpan={span}>
														{formatUploadedAt(availableDocumentUploadedAt(row))}
													</TableCell>
													<TableCell
														className={cn(textCellClass, "align-top")}
														title={row.clientName}
														rowSpan={span}
													>
														{row.clientName}
													</TableCell>
													<TableCell className={cn(textCellClass, "align-top")} rowSpan={span}>
														<div className="flex flex-wrap items-center gap-2">
															<span>Open for quotes</span>
															{row.offersOpenUntil ? (
																<MarketplaceOfferCountdown
																	offersOpenUntil={row.offersOpenUntil}
																	variant="badge"
																	isEnp
																/>
															) : null}
														</div>
													</TableCell>
													<TableCell className={cn(actionCellClass, "align-top")} rowSpan={span}>
														<div className="flex justify-end">
															<AvailableDocumentRowActions
																row={row}
																claimPending={pending}
																reviewPendingKey={reviewPendingKey}
																nowMs={nowMs}
																onReview={file => void reviewDocument(row, file)}
																onQChat={() => openQChat(row)}
																onClaim={id => void claimRequest(id)}
															/>
														</div>
													</TableCell>
												</>
											) : null}
										</TableRow>
									)
								})
							})}
						</TableBody>
					</Table>
				</div>
			)}

			{visibleRows.length > 0 ? (
				<AvailableDocumentsPagination
					page={safePage}
					pageSize={pageSize}
					total={visibleRows.length}
					totalPages={totalPages}
					onPageChange={next => setPage(next)}
					onPageSizeChange={selectPageSize}
				/>
			) : null}

			<EnpReviewDocumentDialog
				open={reviewTarget !== null}
				onOpenChange={open => {
					if (!open) setReviewTarget(null)
				}}
				reviewRequestId={reviewTarget?.reviewRequestId ?? ""}
				clientName={reviewTarget?.clientName ?? ""}
				target={reviewTarget?.target ?? null}
			/>
			<DmPeerChatSheet
				open={chatTarget !== null}
				onOpenChange={open => {
					if (!open) setChatTarget(null)
				}}
				peerUserId={chatTarget?.clientId ?? null}
				peerName={chatTarget?.clientName ?? "Client"}
				contextLabel={chatTarget ? availableDocumentChatLabel(chatTarget.documents) : undefined}
			/>
		</div>
	)
}

function AvailableDocumentsPagination({
	page,
	pageSize,
	total,
	totalPages,
	onPageChange,
	onPageSizeChange,
}: {
	page: number
	pageSize: AvailableDocumentPageSize
	total: number
	totalPages: number
	onPageChange: (page: number) => void
	onPageSizeChange: (pageSize: AvailableDocumentPageSize) => void
}) {
	const from = total === 0 ? 0 : (page - 1) * pageSize + 1
	const to = Math.min(page * pageSize, total)

	return (
		<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
				<p className="text-muted-foreground text-sm tabular-nums">
					Showing {from}–{to} of {total}
				</p>
				<label
					className="text-muted-foreground flex items-center gap-2 text-sm"
					htmlFor="available-documents-page-size"
				>
					Rows per page
					<select
						id="available-documents-page-size"
						aria-label="Rows per page"
						className="border-input bg-background h-8 rounded-md border px-2 text-sm"
						value={pageSize}
						onChange={event => {
							const next = Number(event.target.value)
							if (isAvailableDocumentPageSize(next)) onPageSizeChange(next)
						}}
					>
						{AVAILABLE_DOCUMENT_PAGE_SIZES.map(size => (
							<option key={size} value={size}>
								{size}
							</option>
						))}
					</select>
				</label>
			</div>
			<nav aria-label="Available documents pages" className="flex flex-wrap items-center gap-1">
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={page <= 1}
					onClick={() => onPageChange(page - 1)}
				>
					Previous
				</Button>
				{pageWindow(page, totalPages).map(item =>
					typeof item === "number" ? (
						<Button
							key={item}
							type="button"
							variant={item === page ? "outline" : "ghost"}
							size="icon-sm"
							aria-current={item === page ? "page" : undefined}
							aria-label={`Page ${item}`}
							onClick={() => onPageChange(item)}
							className="tabular-nums"
						>
							{item}
						</Button>
					) : (
						<span key={item} className="text-muted-foreground w-6 text-center" aria-hidden>
							…
						</span>
					)
				)}
				<span className="text-muted-foreground px-2 text-sm tabular-nums">
					Page {page} of {totalPages}
				</span>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={page >= totalPages}
					onClick={() => onPageChange(page + 1)}
				>
					Next
				</Button>
			</nav>
		</div>
	)
}
