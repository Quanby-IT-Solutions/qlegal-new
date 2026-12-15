"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type {
	EnbAccessRequest,
	RegistryAct as RegistryActApi,
	SessionBootstrap,
	UserProfile,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/core/components/ui/table"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import {
	useEnbAccessRequestsQuery,
	useLedgerSignatureQuery,
	useRegistryActsQuery,
	useRegistryBulkScSyncMutation,
	useRegistryExportContextQuery,
} from "../api/registry.hooks"
import { RegistryActingEnpProvider } from "../lib/registry-acting-enp-context"
import { enpDigitalSignatureForExport } from "../lib/enp-digital-signature-for-export"
import { generateCsvContent, type RegistryActType } from "../lib/fixtures"
import { mapApiRegistryActToRow } from "../lib/map-api-registry-act"
import {
	actMatchesSearch,
	bookYearKey,
	buildBookFilterOptions,
	compareActsByBookOrder,
	compareActsByNewest,
	currentBookYearKey,
	labelForBookYearKey,
	resolveBookFilterKey,
	type BookYearKey,
	type RegistryBookSort,
	type RegistryPageSize,
} from "../lib/notarial-book-filters"
import {
	buildNotarialRegisterHtml,
	openNotarialRegisterPrintWindow,
} from "../lib/notarial-register-export"
import { BulkSyncDialog } from "./bulk-sync-dialog"
import { MonthlyBookNavigator } from "./monthly-book-navigator"
import { RecordIncompleteActDialog } from "./record-incomplete-act-dialog"
import { RegistryCtcRequestsSection } from "./registry-ctc-requests-section"
import { RegistryFiltersToolbar } from "./registry-filters-toolbar"
import { RegistryKpiTiles } from "./registry-kpi-tiles"
import { RegistryTable } from "./registry-table"
import { RegistryTablePagination } from "./registry-table-pagination"
import { RoleGate } from "./role-gate"
import { SubmitMonthlyBookEmailSheet } from "./submit-monthly-book-email-sheet"

const DEFAULT_REGISTRY_PAGE_SIZE: RegistryPageSize = 10

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const registryApi = orpc as any

function RegistryContentInner({
	initialProfile,
	actingEnpUserId,
}: {
	initialProfile?: UserProfile | SessionBootstrap | null
	actingEnpUserId?: string
}) {
	const profileQ = useAuthProfileMeQuery(
		initialProfile && "createdAt" in initialProfile ? initialProfile : undefined
	)
	const profile =
		(profileQ.data as UserProfile | undefined) ??
		(initialProfile && "createdAt" in initialProfile ? initialProfile : undefined)
	const role = profile?.role ?? initialProfile?.role
	const isEnp = role === "enp"
	const isEnterpriseSecretaryActing =
		role === "secretary" && Boolean(actingEnpUserId?.trim())
	const canUseRegistry = isEnp || isEnterpriseSecretaryActing
	// Secretaries (ENP or enterprise kind) only view a covered ENP's book; the server returns 403
	// on every write, so none of the write controls are shown to them.
	const readOnly = role === "secretary" || Boolean(actingEnpUserId?.trim())

	// Gate on the resolved role (server-provided when available), so the list fires on mount for
	// ENPs without waiting on the client profile request.
	const listQ = useRegistryActsQuery(canUseRegistry)
	const ledgerSignatureQ = useLedgerSignatureQuery(canUseRegistry)
	const enpSignatureImageData = enpDigitalSignatureForExport(ledgerSignatureQ.data)
	const exportContextQ = useRegistryExportContextQuery(canUseRegistry)
	const enbRequestsQ = useEnbAccessRequestsQuery(canUseRegistry)
	const queryClient = useQueryClient()
	const router = useRouter()
	const bulkMutation = useRegistryBulkScSyncMutation()
	const [submitMonthlyOpen, setSubmitMonthlyOpen] = React.useState(false)

	const acts = React.useMemo(() => {
		const rawList = Array.isArray(listQ.data) ? (listQ.data as RegistryActApi[]) : []
		return rawList.map(mapApiRegistryActToRow)
	}, [listQ.data])
	const loadFailed = listQ.isError

	const [search, setSearch] = React.useState("")
	const [actTypeFilter, setActTypeFilter] = React.useState<RegistryActType | "all">("all")
	const activeBookKey = React.useMemo(() => currentBookYearKey(), [])
	const [bookFilter, setBookFilter] = React.useState<BookYearKey | "all">(activeBookKey)
	const [sortBy, setSortBy] = React.useState<RegistryBookSort>("book")
	const [pageSize, setPageSize] = React.useState<RegistryPageSize>(DEFAULT_REGISTRY_PAGE_SIZE)
	const [page, setPage] = React.useState(1)
	const [bulkOpen, setBulkOpen] = React.useState(false)
	const [incompleteOpen, setIncompleteOpen] = React.useState(false)

	const bookFilterOptions = React.useMemo(
		() => buildBookFilterOptions(acts, { anchorKey: activeBookKey }),
		[acts, activeBookKey]
	)
	const resolvedBookKey = React.useMemo(() => resolveBookFilterKey(bookFilter), [bookFilter])

	const filtered = React.useMemo(() => {
		let result = acts
		if (actTypeFilter !== "all") {
			result = result.filter(a => a.actType === actTypeFilter)
		}
		if (resolvedBookKey) {
			result = result.filter(a => bookYearKey(a) === resolvedBookKey)
		}
		if (search.trim()) {
			const q = search.trim()
			result = result.filter(a => actMatchesSearch(a, q))
		}
		const sorted = [...result]
		sorted.sort(sortBy === "book" ? compareActsByBookOrder : compareActsByNewest)
		return sorted
	}, [acts, actTypeFilter, resolvedBookKey, search, sortBy])

	const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
	const safePage = Math.min(page, totalPages)
	const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

	React.useEffect(() => {
		if (!canUseRegistry) return
		const invalidate = () => {
			void queryClient.invalidateQueries({
				queryKey: registryApi.registry.listEnbAccessRequests.key(),
			})
		}
		const offCtc = subscribeQlegalEvent("signed:ctc-payment-updated", invalidate)
		const offEnb = subscribeQlegalEvent("enb-access:payment-updated", invalidate)
		return () => {
			offCtc()
			offEnb()
		}
	}, [canUseRegistry, queryClient])

	React.useEffect(() => {
		setPage(1)
	}, [search, actTypeFilter, bookFilter, sortBy, pageSize])

	const kpis = React.useMemo(() => {
		const total = acts.length
		const currentBookCount = acts.filter(a => bookYearKey(a) === activeBookKey).length
		const pendingSync = acts.filter(
			a => a.scSync === "pending" || a.scSync === "not_started"
		).length
		return {
			total,
			currentBook: {
				label: labelForBookYearKey(activeBookKey),
				count: currentBookCount,
			},
			pendingSync,
		}
	}, [acts, activeBookKey])

	const enbRequestsFromActs = React.useMemo(() => {
		const map = new Map<string, EnbAccessRequest>()
		for (const act of acts) {
			for (const req of act.enbAccessRequests ?? []) {
				map.set(req.id, req)
			}
		}
		return [...map.values()]
	}, [acts])

	const enbRequests = React.useMemo(() => {
		const enbRequestsFromQuery: EnbAccessRequest[] = Array.isArray(enbRequestsQ.data)
			? (enbRequestsQ.data as EnbAccessRequest[])
			: []
		const map = new Map<string, EnbAccessRequest>()
		for (const req of enbRequestsFromActs) map.set(req.id, req)
		for (const req of enbRequestsFromQuery) map.set(req.id, req)
		return [...map.values()].sort(
			(a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
		)
	}, [enbRequestsFromActs, enbRequestsQ.data])

	const pendingCtcCount = enbRequests.filter(
		r => r.certifiedTrueCopy && r.outcome === "pending"
	).length

	const storageExpiringCount = acts.filter(a => a.storageStatus === "expiring").length
	const storageExpiredCount = acts.filter(a => a.storageStatus === "expired").length

	const reviewEnbRequest = React.useCallback(
		(request: EnbAccessRequest) => {
			router.push(`/enb-access?decide=${request.id}`)
		},
		[router]
	)

	const pendingIds = React.useMemo(
		() => acts.filter(a => a.scSync === "pending" || a.scSync === "not_started").map(a => a.id),
		[acts]
	)

	const monthlyBookActs = React.useMemo(() => {
		if (!resolvedBookKey) return []
		return acts.filter(a => bookYearKey(a) === resolvedBookKey)
	}, [acts, resolvedBookKey])

	const monthlyBookForSubmit = React.useMemo(
		() => [...monthlyBookActs].sort(compareActsByBookOrder),
		[monthlyBookActs]
	)

	const runSync = React.useCallback(
		async (id: string) => {
			await bulkMutation.mutateAsync([id])
		},
		[bulkMutation]
	)

	const handleExportCsv = React.useCallback(() => {
		const csv = generateCsvContent(filtered)
		const blob = new Blob([csv], { type: "text/csv" })
		const url = URL.createObjectURL(blob)
		const a = document.createElement("a")
		a.href = url
		a.download = `registry-export-${new Date().toISOString().slice(0, 10)}.csv`
		a.click()
		URL.revokeObjectURL(url)
	}, [filtered])

	// eslint-disable-next-line react-hooks/preserve-manual-memoization
	const handleExportPdf = React.useCallback(() => {
		// Empty monthly books are still exportable (header + certification; no entry rows).
		if (!profile) return
		try {
			const html = buildNotarialRegisterHtml(filtered, {
				profile,
				assetOrigin: window.location.origin,
				enpSignatureImageData,
				enfAccreditationNo: exportContextQ.data?.enfAccreditationNo ?? undefined,
				bookYearKey: resolvedBookKey,
			})
			openNotarialRegisterPrintWindow(html)
			if (!enpSignatureImageData) {
				toast.info("No ENP signature on file — add one with the “ENP signature” button.")
			}
		} catch (e) {
			const message = e instanceof Error ? e.message : "Could not open PDF export"
			toast.error(message)
		}
	}, [
		filtered,
		profile,
		enpSignatureImageData,
		exportContextQ.data?.enfAccreditationNo,
		resolvedBookKey,
	])

	if (profileQ.isPending && !profile) {
		return <p className="text-muted-foreground text-sm">Loading…</p>
	}

	if (!canUseRegistry) {
		return <RoleGate role={role ?? "client"} />
	}

	if (listQ.isLoading) {
		return <RegistryContentSkeleton />
	}

	const tableEmptyMessage =
		acts.length === 0
			? "No registry entries yet. Acts are added when you end a meeting, after Blockchain marks each document as completed."
			: "No registry acts match your search or filters."

	return (
		<div className="w-full min-w-0 space-y-4">
			{loadFailed ? (
				<div className="bg-destructive/10 text-destructive border-destructive/30 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
					<span>
						We couldn&apos;t load your notarial book. You can retry, or continue — new entries will
						appear once the API responds.
					</span>
					<Button
						size="sm"
						variant="outline"
						className="border-destructive/40 shrink-0"
						onClick={() => void listQ.refetch()}
					>
						Retry
					</Button>
				</div>
			) : null}

			<RegistryKpiTiles
				total={kpis.total}
				currentBook={kpis.currentBook}
				pendingSync={kpis.pendingSync}
			/>

			{readOnly ? (
				<p
					data-testid="registry-read-only-notice"
					className="bg-muted/40 text-muted-foreground rounded-lg border px-4 py-3 text-sm"
				>
					<strong className="text-foreground font-medium">View only.</strong> You can view, search
					and export this notary&apos;s notarial book and open its documents. Only the notary can
					submit, sync, record, void or change entries.
				</p>
			) : null}

			{pendingCtcCount > 0 ? (
				<div className="bg-primary/10 border-primary/30 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm">
					<p>
						<strong className="font-medium">{pendingCtcCount}</strong> principal certified true copy
						request{pendingCtcCount === 1 ? "" : "s"} {readOnly ? "pending" : "need your review"}{" "}
						below.
					</p>
					<Button
						size="sm"
						variant="secondary"
						onClick={() => {
							document.getElementById("registry-ctc-requests")?.scrollIntoView({
								behavior: "smooth",
								block: "start",
							})
						}}
					>
						Review CTC requests
					</Button>
				</div>
			) : null}

			<div id="registry-ctc-requests">
				<RegistryCtcRequestsSection
					requests={enbRequests}
					isLoading={enbRequestsQ.isLoading}
					isError={enbRequestsQ.isError}
					onRetry={() => void enbRequestsQ.refetch()}
				/>
			</div>

			{storageExpiredCount > 0 || storageExpiringCount > 0 ? (
				<div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">
					<p>
						{storageExpiredCount > 0 ? (
							<>
								<strong className="font-medium">{storageExpiredCount}</strong> document
								{storageExpiredCount === 1 ? "" : "s"} have expired free storage
								{storageExpiringCount > 0 ? " · " : "."}
							</>
						) : null}
						{storageExpiringCount > 0 ? (
							<>
								<strong className="font-medium">{storageExpiringCount}</strong> document
								{storageExpiringCount === 1 ? "" : "s"} expire within 14 days.
							</>
						) : null}{" "}
						Upgrade Storage Period costs 1 token per document for 1 year.
					</p>
				</div>
			) : null}

			<MonthlyBookNavigator
				bookKey={resolvedBookKey}
				activeBookKey={activeBookKey}
				entryCount={resolvedBookKey ? monthlyBookActs.length : acts.length}
				onSelectBook={key => setBookFilter(key)}
				onSubmitBook={
					resolvedBookKey && !readOnly ? () => setSubmitMonthlyOpen(true) : undefined
				}
			/>

			<RegistryFiltersToolbar
				search={search}
				onSearchChange={setSearch}
				bookFilter={bookFilter}
				onBookFilterChange={setBookFilter}
				bookOptions={bookFilterOptions}
				activeBookKey={activeBookKey}
				sortBy={sortBy}
				onSortChange={setSortBy}
				actTypeFilter={actTypeFilter}
				onActTypeFilterChange={setActTypeFilter}
				pendingSyncCount={pendingIds.length}
				onRecordIncomplete={() => setIncompleteOpen(true)}
				onBulkSync={() => setBulkOpen(true)}
				onExportCsv={handleExportCsv}
				onExportPdf={handleExportPdf}
				canEditLedgerSignature={!readOnly}
				readOnly={readOnly}
			/>

			<RegistryTable
				acts={paged}
				runSync={runSync}
				emptyMessage={tableEmptyMessage}
				enbAccessRequests={enbRequests}
				onReviewEnbRequest={readOnly ? undefined : reviewEnbRequest}
				readOnly={readOnly}
			/>

			<RegistryTablePagination
				page={safePage}
				totalPages={totalPages}
				pageSize={pageSize}
				totalItems={filtered.length}
				onPageChange={setPage}
				onPageSizeChange={size => {
					setPageSize(size)
					setPage(1)
				}}
			/>

			{readOnly ? null : (
				<BulkSyncDialog
					open={bulkOpen}
					onOpenChange={setBulkOpen}
					pendingIds={pendingIds}
					acts={acts}
					runBulkSync={ids => bulkMutation.mutateAsync(ids)}
				/>
			)}

			{resolvedBookKey && !readOnly ? (
				<SubmitMonthlyBookEmailSheet
					open={submitMonthlyOpen}
					onOpenChange={setSubmitMonthlyOpen}
					bookYearKey={resolvedBookKey}
					acts={monthlyBookForSubmit}
					profile={profile}
					enpSignatureImageData={enpSignatureImageData}
					enfAccreditationNo={exportContextQ.data?.enfAccreditationNo ?? null}
				/>
			) : null}

			{readOnly ? null : (
				<RecordIncompleteActDialog open={incompleteOpen} onOpenChange={setIncompleteOpen} />
			)}
		</div>
	)
}

export function RegistryContent({
	initialProfile,
	actingEnpUserId,
}: {
	initialProfile?: UserProfile | SessionBootstrap | null
	/** Secretary: view this covered ENP's notarial book (read-only; writes are hidden and 403). */
	actingEnpUserId?: string
}) {
	return (
		<RegistryActingEnpProvider actingEnpUserId={actingEnpUserId}>
			<RegistryContentInner initialProfile={initialProfile} actingEnpUserId={actingEnpUserId} />
		</RegistryActingEnpProvider>
	)
}

function RegistryContentSkeleton() {
	const activeBookKey = currentBookYearKey()
	const activeBookLabel = labelForBookYearKey(activeBookKey)
	const kpiLabels = ["Total Acts", activeBookLabel, "Pending SC Sync"]
	const tableHeaders = [
		"",
		"Doc No.",
		"Page",
		"Book",
		"Entry no.",
		"Date",
		"Document",
		"Notarial act",
		"Fee",
		"Remarks",
		"SC Sync",
		"NRID",
		"Project UUID",
		"Password",
		"Notarized PDF",
		"Sync",
	]

	return (
		<div className="w-full min-w-0 space-y-4" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading notarial book…</span>

			<div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
				{kpiLabels.map(label => (
					<Card key={label} size="sm">
						<CardHeader className="pb-1">
							<CardTitle className="text-muted-foreground text-xs font-medium">{label}</CardTitle>
						</CardHeader>
						<CardContent>
							<Skeleton className="h-8 w-16" />
						</CardContent>
					</Card>
				))}
			</div>

			<div className="space-y-3 rounded-lg border px-4 py-3">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<Skeleton className="h-8 w-32 rounded-md" />
					<div className="min-w-0 flex-1 space-y-2">
						<Skeleton className="mx-auto h-4 w-36" />
						<Skeleton className="mx-auto h-3 w-52 max-w-full" />
					</div>
					<Skeleton className="h-8 w-28 rounded-md" />
				</div>
				<div className="flex justify-center border-t pt-3">
					<Skeleton className="h-8 w-40 rounded-md" />
				</div>
			</div>

			<div className="space-y-3 rounded-lg border p-4">
				<div className="grid gap-3 lg:grid-cols-[minmax(12rem,1.4fr)_minmax(11rem,1fr)_minmax(9rem,0.8fr)_minmax(9rem,0.8fr)] lg:items-end">
					{["Search", "Monthly book", "Sort", "Act type"].map((label, index) => (
						<div key={label} className="flex min-w-0 flex-col gap-1.5">
							<p className="text-muted-foreground text-xs font-medium">{label}</p>
							<Skeleton className={index === 0 ? "h-9 w-full" : "h-9 w-full rounded-md"} />
						</div>
					))}
				</div>
				<div className="flex flex-wrap gap-2 border-t pt-3">
					<Skeleton className="h-8 w-36 rounded-md" />
					<Skeleton className="h-8 w-32 rounded-md" />
					<div className="flex flex-wrap gap-2 sm:ml-auto">
						<Skeleton className="h-8 w-24 rounded-md" />
						<Skeleton className="h-8 w-24 rounded-md" />
					</div>
				</div>
			</div>

			<div className="min-w-0 overflow-hidden rounded-lg border">
				<div className="relative max-w-full min-w-0 overflow-x-auto">
					<table className="w-full min-w-[80rem] table-fixed caption-bottom border-separate border-spacing-0 text-sm">
						<TableHeader>
							<TableRow>
								{tableHeaders.map((header, index) => (
									<TableHead
										key={`${header}-${index}`}
										className={
											index === 0
												? "w-8"
												: index < 4
													? "w-[4.5rem] text-center"
													: index === 8
														? "w-[4.5rem] text-right"
														: "w-[8rem]"
										}
									>
										{header}
									</TableHead>
								))}
							</TableRow>
						</TableHeader>
						<TableBody>
							{Array.from({ length: 6 }, (_, rowIndex) => (
								<TableRow key={rowIndex}>
									<TableCell>
										<Skeleton className="size-3" />
									</TableCell>
									{Array.from({ length: 13 }, (_, cellIndex) => (
										<TableCell key={cellIndex}>
											<Skeleton
												className={
													cellIndex === 5
														? "h-4 w-36"
														: cellIndex === 8
															? "h-5 w-20 rounded-full"
															: cellIndex === 11
																? "h-8 w-28 rounded-md"
																: "h-4 w-20"
												}
											/>
										</TableCell>
									))}
								</TableRow>
							))}
						</TableBody>
					</table>
				</div>
			</div>

			<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
				<Skeleton className="h-4 w-44" />
				<div className="flex items-center gap-2">
					<Skeleton className="h-8 w-24 rounded-md" />
					<Skeleton className="h-8 w-20 rounded-md" />
					<Skeleton className="h-8 w-20 rounded-md" />
				</div>
			</div>
		</div>
	)
}
