"use client"

import * as React from "react"
import { Csv01Icon, Pdf01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { EnbAccessRequest, RegistryAct as RegistryActApi, UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import {
	useEnbAccessRequestsQuery,
	useRegistryActsQuery,
	useRegistryBulkScSyncMutation,
} from "../api/registry.hooks"
import {
	displayEntryNumber,
	generateCsvContent,
	REGISTRY_ACT_TYPE_LABELS,
	type RegistryAct,
	type RegistryActType,
} from "../lib/fixtures"
import { mapApiRegistryActToRow } from "../lib/map-api-registry-act"
import {
	buildNotarialRegisterHtml,
	openNotarialRegisterPrintWindow,
} from "../lib/notarial-register-export"
import { BulkSyncDialog } from "./bulk-sync-dialog"
import { EnbAccessRequestsPanel } from "./enb-access-requests-panel"
import { RecordIncompleteActDialog } from "./record-incomplete-act-dialog"
import { RegistryKpiTiles } from "./registry-kpi-tiles"
import { RegistryTable } from "./registry-table"
import { RoleGate } from "./role-gate"

const ITEMS_PER_PAGE = 5

export function RegistryContent() {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const role = profile?.role
	const isEnp = role === "enp"

	const listQ = useRegistryActsQuery(Boolean(isEnp && !profileQ.isPending))
	const enbRequestsQ = useEnbAccessRequestsQuery(Boolean(isEnp && !profileQ.isPending))
	const bulkMutation = useRegistryBulkScSyncMutation()
	const [decideRequestId, setDecideRequestId] = React.useState<string | null>(null)

	const rawList = Array.isArray(listQ.data) ? (listQ.data as RegistryActApi[]) : []
	const acts = React.useMemo(() => rawList.map(mapApiRegistryActToRow), [rawList])
	const loadFailed = listQ.isError

	const [search, setSearch] = React.useState("")
	const [actTypeFilter, setActTypeFilter] = React.useState<RegistryActType | "all">("all")
	const [page, setPage] = React.useState(1)
	const [bulkOpen, setBulkOpen] = React.useState(false)
	const [incompleteOpen, setIncompleteOpen] = React.useState(false)

	const filtered = React.useMemo(() => {
		let result = acts
		if (actTypeFilter !== "all") {
			result = result.filter(a => a.actType === actTypeFilter)
		}
		if (search.trim()) {
			const q = search.toLowerCase()
			result = result.filter(
				a =>
					a.registryNo.toLowerCase().includes(q) ||
					a.documentTitle.toLowerCase().includes(q) ||
					a.nrid.toLowerCase().includes(q) ||
					(a.projectUuid?.toLowerCase().includes(q) ?? false) ||
					a.principals.some(p => p.name.toLowerCase().includes(q))
			)
		}
		return result
	}, [acts, actTypeFilter, search])

	const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE))
	const safePage = Math.min(page, totalPages)
	const paged = filtered.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE)

	React.useEffect(() => {
		setPage(1)
	}, [search, actTypeFilter])

	const kpis = React.useMemo(() => {
		const now = new Date()
		const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
		const total = acts.length
		const monthly = acts.filter(a => a.date.startsWith(ym)).length
		const pendingSync = acts.filter(
			a => a.scSync === "pending" || a.scSync === "not_started"
		).length
		return { total, monthly, pendingSync }
	}, [acts])

	const enbRequestsFromActs = React.useMemo(() => {
		const map = new Map<string, EnbAccessRequest>()
		for (const act of acts) {
			for (const req of act.enbAccessRequests ?? []) {
				map.set(req.id, req)
			}
		}
		return [...map.values()]
	}, [acts])

	const enbRequestsFromQuery: EnbAccessRequest[] = Array.isArray(enbRequestsQ.data)
		? (enbRequestsQ.data as EnbAccessRequest[])
		: []

	const enbRequests = React.useMemo(() => {
		const map = new Map<string, EnbAccessRequest>()
		for (const req of enbRequestsFromActs) map.set(req.id, req)
		for (const req of enbRequestsFromQuery) map.set(req.id, req)
		return [...map.values()].sort(
			(a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
		)
	}, [enbRequestsFromActs, enbRequestsFromQuery])

	const pendingCtcCount = enbRequests.filter(
		r => r.certifiedTrueCopy && r.outcome === "pending"
	).length

	const reviewEnbRequest = React.useCallback((request: EnbAccessRequest) => {
		setDecideRequestId(request.id)
		document.getElementById("enb-access-requests")?.scrollIntoView({ behavior: "smooth" })
	}, [])

	const registryActOptions = React.useMemo(
		() =>
			acts.map(a => ({
				id: a.id,
				label: `${displayEntryNumber(a)} — ${a.documentTitle}`,
			})),
		[acts]
	)

	const pendingIds = React.useMemo(
		() => acts.filter(a => a.scSync === "pending" || a.scSync === "not_started").map(a => a.id),
		[acts]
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

	const handleExportPdf = React.useCallback(() => {
		if (!profile || filtered.length === 0) return
		try {
			const html = buildNotarialRegisterHtml(filtered, {
				profile,
				assetOrigin: window.location.origin,
			})
			openNotarialRegisterPrintWindow(html)
		} catch (e) {
			const message = e instanceof Error ? e.message : "Could not open PDF export"
			toast.error(message)
		}
	}, [filtered, profile])

	if (profileQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading…</p>
	}

	if (!isEnp) {
		return <RoleGate role={role ?? "client"} />
	}

	if (listQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading notarial book…</p>
	}

	const tableEmptyMessage =
		acts.length === 0
			? "No registry entries yet. Acts are added when you end a meeting, after DocOnChain marks each document as completed."
			: "No registry acts match your search or filters."

	return (
		<div className="min-w-0 w-full space-y-4">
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

			<RegistryKpiTiles total={kpis.total} monthly={kpis.monthly} pendingSync={kpis.pendingSync} />

			{pendingCtcCount > 0 ? (
				<div className="bg-primary/10 border-primary/30 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm">
					<p>
						<strong className="font-medium">{pendingCtcCount}</strong> principal certified true copy
						request{pendingCtcCount === 1 ? "" : "s"} need your review.
					</p>
					<Button
						size="sm"
						variant="secondary"
						onClick={() =>
							document.getElementById("enb-access-requests")?.scrollIntoView({ behavior: "smooth" })
						}
					>
						Review requests
					</Button>
				</div>
			) : null}

			<div className="bg-muted/40 rounded-lg border px-4 py-3 text-sm">
				<p className="text-muted-foreground">
					Notarial book entries follow the Supreme Court Electronic Notarial Book (12 columns).
					<strong className="text-foreground font-medium"> Export PDF</strong> opens the landscape
					SC register in a new tab — use{" "}
					<strong className="text-foreground font-medium">Save as PDF</strong> in the print dialog.
				</p>
			</div>

			<div className="flex flex-wrap items-center gap-3">
				<Input
					placeholder="Search notarial book…"
					value={search}
					onChange={e => setSearch(e.target.value)}
					className="w-full min-w-0 sm:w-60"
				/>
				<Select
					value={actTypeFilter}
					onValueChange={v => setActTypeFilter(v as RegistryActType | "all")}
				>
					<SelectTrigger className="w-full min-w-0 sm:w-48">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All Types</SelectItem>
						{(Object.keys(REGISTRY_ACT_TYPE_LABELS) as RegistryActType[]).map(k => (
							<SelectItem key={k} value={k}>
								{REGISTRY_ACT_TYPE_LABELS[k]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>

				<div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
					<Button size="sm" variant="outline" onClick={() => setIncompleteOpen(true)}>
						Record incomplete act
					</Button>
					{pendingIds.length > 0 && (
						<Button size="sm" variant="secondary" onClick={() => setBulkOpen(true)}>
							Sync All Pending ({pendingIds.length})
						</Button>
					)}
					<Button size="sm" variant="outline" onClick={handleExportCsv}>
						<HugeiconsIcon icon={Csv01Icon} className="size-3.5" strokeWidth={2} />
						Export CSV
					</Button>
					<Button
						size="sm"
						variant="outline"
						onClick={handleExportPdf}
						disabled={filtered.length === 0}
					>
						<HugeiconsIcon icon={Pdf01Icon} className="size-3.5" strokeWidth={2} />
						Export PDF
					</Button>
				</div>
			</div>

			<RegistryTable
				acts={paged}
				runSync={runSync}
				emptyMessage={tableEmptyMessage}
				enbAccessRequests={enbRequests}
				onReviewEnbRequest={reviewEnbRequest}
			/>

			{filtered.length > 0 && (
				<div className="flex items-center justify-between">
					<p className="text-muted-foreground text-xs">
						Showing {(safePage - 1) * ITEMS_PER_PAGE + 1}–
						{Math.min(safePage * ITEMS_PER_PAGE, filtered.length)} of {filtered.length}
					</p>
					{totalPages > 1 ? (
						<div className="flex gap-1">
							<Button
								size="sm"
								variant="outline"
								disabled={safePage <= 1}
								onClick={() => setPage(p => p - 1)}
							>
								Previous
							</Button>
							<Button
								size="sm"
								variant="outline"
								disabled={safePage >= totalPages}
								onClick={() => setPage(p => p + 1)}
							>
								Next
							</Button>
						</div>
					) : (
						<span />
					)}
				</div>
			)}

			<BulkSyncDialog
				open={bulkOpen}
				onOpenChange={setBulkOpen}
				pendingIds={pendingIds}
				acts={acts}
				runBulkSync={ids => bulkMutation.mutateAsync(ids)}
			/>

			<RecordIncompleteActDialog open={incompleteOpen} onOpenChange={setIncompleteOpen} />

			<div className="rounded-lg border p-4">
				<EnbAccessRequestsPanel
					registryActOptions={registryActOptions}
					registryActs={acts}
					requests={enbRequests}
					isLoading={enbRequestsQ.isLoading}
					isError={enbRequestsQ.isError}
					onRetry={() => void enbRequestsQ.refetch()}
					openDecideRequestId={decideRequestId}
					onOpenDecideRequestIdChange={setDecideRequestId}
				/>
			</div>
		</div>
	)
}
