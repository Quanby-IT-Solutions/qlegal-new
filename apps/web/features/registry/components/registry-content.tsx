"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"

import {
	ACT_TYPE_LABELS,
	FIXTURE_REGISTRY_ACTS,
	generateCsvContent,
	getRegistryKpis,
	type ActType,
	type RegistryAct,
	type SCSyncStatus,
	type UserRole,
} from "../lib/fixtures"
import { BulkSyncDialog } from "./bulk-sync-dialog"
import { RegistryKpiTiles } from "./registry-kpi-tiles"
import { RegistryTable } from "./registry-table"
import { RoleGate } from "./role-gate"

const ITEMS_PER_PAGE = 5

export function RegistryContent() {
	const [fixtureRole, setFixtureRole] = React.useState<UserRole>("enp")
	const [acts, setActs] = React.useState<RegistryAct[]>(FIXTURE_REGISTRY_ACTS)
	const [search, setSearch] = React.useState("")
	const [actTypeFilter, setActTypeFilter] = React.useState<ActType | "all">("all")
	const [page, setPage] = React.useState(1)
	const [bulkOpen, setBulkOpen] = React.useState(false)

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

	const kpis = React.useMemo(() => getRegistryKpis(), [])

	const pendingIds = React.useMemo(
		() => acts.filter(a => a.scSync === "pending" || a.scSync === "not_started").map(a => a.id),
		[acts]
	)

	const handleSyncAct = React.useCallback((id: string) => {
		setActs(prev =>
			prev.map(a =>
				a.id === id
					? {
							...a,
							scSync: "synced" as SCSyncStatus,
							scFailureReason: null,
							scFailureTimestamp: null,
						}
					: a
			)
		)
	}, [])

	const handleRefetchDC = React.useCallback((id: string) => {
		setActs(prev =>
			prev.map(a =>
				a.id === id
					? {
							...a,
							dcStatus: "uploaded" as const,
							dcVaultLink: `https://doconchain.example/vault/${a.id}`,
						}
					: a
			)
		)
	}, [])

	const handleBulkSyncComplete = React.useCallback(
		(results: Record<string, "synced" | "failed" | "pending_pdf">) => {
			setActs(prev =>
				prev.map(a => {
					const r = results[a.id]
					if (!r) return a
					if (r === "synced")
						return {
							...a,
							scSync: "synced" as SCSyncStatus,
							scFailureReason: null,
							scFailureTimestamp: null,
						}
					if (r === "failed")
						return {
							...a,
							scSync: "failed" as SCSyncStatus,
							scFailureReason: "Bulk sync failed — timeout",
							scFailureTimestamp: new Date().toISOString(),
						}
					return a
				})
			)
		},
		[]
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
		const csv = generateCsvContent(filtered)
		const blob = new Blob([`Registry Export (PDF placeholder)\n\n${csv}`], { type: "text/plain" })
		const url = URL.createObjectURL(blob)
		const a = document.createElement("a")
		a.href = url
		a.download = `registry-export-${new Date().toISOString().slice(0, 10)}.txt`
		a.click()
		URL.revokeObjectURL(url)
	}, [filtered])

	if (fixtureRole !== "enp") {
		return (
			<div className="space-y-4">
				<FixtureRoleControl role={fixtureRole} onChange={setFixtureRole} />
				<RoleGate role={fixtureRole} />
			</div>
		)
	}

	return (
		<div className="space-y-4">
			<FixtureRoleControl role={fixtureRole} onChange={setFixtureRole} />

			<RegistryKpiTiles total={kpis.total} monthly={kpis.monthly} pendingSync={kpis.pendingSync} />

			{/* Toolbar */}
			<div className="flex flex-wrap items-center gap-3">
				<Input
					placeholder="Search registry…"
					value={search}
					onChange={e => setSearch(e.target.value)}
					className="w-60"
				/>
				<Select value={actTypeFilter} onValueChange={v => setActTypeFilter(v as ActType | "all")}>
					<SelectTrigger className="w-48">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All Types</SelectItem>
						{Object.entries(ACT_TYPE_LABELS).map(([k, v]) => (
							<SelectItem key={k} value={k}>
								{v}
							</SelectItem>
						))}
					</SelectContent>
				</Select>

				<div className="ml-auto flex gap-2">
					{pendingIds.length > 0 && (
						<Button size="sm" variant="secondary" onClick={() => setBulkOpen(true)}>
							Sync All Pending ({pendingIds.length})
						</Button>
					)}
					<Button size="sm" variant="outline" onClick={handleExportCsv}>
						Export CSV
					</Button>
					<Button size="sm" variant="outline" onClick={handleExportPdf}>
						Export PDF
					</Button>
				</div>
			</div>

			<RegistryTable acts={paged} onSyncAct={handleSyncAct} onRefetchDC={handleRefetchDC} />

			{totalPages > 1 && (
				<div className="flex items-center justify-between">
					<p className="text-muted-foreground text-xs">
						Showing {(safePage - 1) * ITEMS_PER_PAGE + 1}–
						{Math.min(safePage * ITEMS_PER_PAGE, filtered.length)} of {filtered.length}
					</p>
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
				</div>
			)}

			<BulkSyncDialog
				open={bulkOpen}
				onOpenChange={setBulkOpen}
				pendingIds={pendingIds}
				acts={acts}
				onComplete={handleBulkSyncComplete}
			/>
		</div>
	)
}

function FixtureRoleControl({
	role,
	onChange,
}: {
	role: UserRole
	onChange: (r: UserRole) => void
}) {
	const roles: { value: UserRole; label: string }[] = [
		{ value: "enp", label: "ENP (Notary)" },
		{ value: "client", label: "Client" },
		{ value: "staff", label: "Staff" },
		{ value: "admin", label: "Admin" },
	]

	return (
		<Card className="border-dashed border-amber-500/40 bg-amber-50/30 dark:bg-amber-950/10">
			<CardContent className="py-3">
				<div className="flex flex-wrap items-end gap-4">
					<div className="flex items-center gap-2">
						<Badge
							variant="outline"
							className="border-amber-500/40 text-amber-700 dark:text-amber-400"
						>
							Fixture
						</Badge>
						<span className="text-xs font-medium">Role</span>
					</div>
					<Select value={role} onValueChange={v => onChange(v as UserRole)}>
						<SelectTrigger className="w-44">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{roles.map(r => (
								<SelectItem key={r.value} value={r.value}>
									{r.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</CardContent>
		</Card>
	)
}
