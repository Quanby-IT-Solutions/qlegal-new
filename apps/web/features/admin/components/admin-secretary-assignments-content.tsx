"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	ArrowLeft01Icon,
	Search01Icon,
	Tick02Icon,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { AdminAssignableEnp } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	useAdminSecretariesQuery,
	useAdminSecretaryAssignableEnpsQuery,
	useAssignSecretaryEnpMutation,
	useUnassignSecretaryEnpMutation,
} from "@/features/admin/api/admin.hooks"

const PAGE_SIZE = 10

export function AdminSecretaryAssignmentsContent({ secretaryId }: { secretaryId: string }) {
	const secretaries = useAdminSecretariesQuery()
	const enps = useAdminSecretaryAssignableEnpsQuery()
	const assignEnp = useAssignSecretaryEnpMutation()
	const unassignEnp = useUnassignSecretaryEnpMutation()
	const [search, setSearch] = React.useState("")
	const [page, setPage] = React.useState(1)
	const [selectedIds, setSelectedIds] = React.useState<Set<string>>(() => new Set())
	const [initialIds, setInitialIds] = React.useState<Set<string>>(() => new Set())

	const secretary = secretaries.data?.find(item => item.id === secretaryId) ?? null

	React.useEffect(() => {
		if (!secretary) return
		const next = new Set(
			secretary.assignments
				.filter(assignment => assignment.active)
				.map(assignment => assignment.enpUserId)
		)
		setSelectedIds(next)
		setInitialIds(new Set(next))
	}, [secretary])

	const filteredEnps = React.useMemo(() => {
		const q = search.trim().toLowerCase()
		const rows = enps.data ?? []
		if (!q) return rows
		return rows.filter(enp =>
			[enp.name, enp.email, enp.id].some(value => value.toLowerCase().includes(q))
		)
	}, [enps.data, search])

	React.useEffect(() => {
		setPage(1)
	}, [search])

	const totalPages = Math.max(1, Math.ceil(filteredEnps.length / PAGE_SIZE))
	const safePage = Math.min(page, totalPages)
	const pageStart = (safePage - 1) * PAGE_SIZE
	const pageRows = filteredEnps.slice(pageStart, pageStart + PAGE_SIZE)
	const visibleIds = pageRows.map(enp => enp.id)
	const allVisibleSelected =
		visibleIds.length > 0 && visibleIds.every(enpId => selectedIds.has(enpId))
	const selectedCount = selectedIds.size
	const addedCount = [...selectedIds].filter(enpId => !initialIds.has(enpId)).length
	const removedCount = [...initialIds].filter(enpId => !selectedIds.has(enpId)).length
	const hasChanges = addedCount > 0 || removedCount > 0
	const saving = assignEnp.isPending || unassignEnp.isPending
	const loading = secretaries.isPending || enps.isPending

	function toggleEnp(enpId: string, checked: boolean) {
		setSelectedIds(prev => {
			const next = new Set(prev)
			if (checked) next.add(enpId)
			else next.delete(enpId)
			return next
		})
	}

	function toggleVisible(checked: boolean) {
		setSelectedIds(prev => {
			const next = new Set(prev)
			for (const enpId of visibleIds) {
				if (checked) next.add(enpId)
				else next.delete(enpId)
			}
			return next
		})
	}

	function resetDraft() {
		setSelectedIds(new Set(initialIds))
	}

	async function saveAssignments() {
		if (!hasChanges) return
		const addIds = [...selectedIds].filter(enpId => !initialIds.has(enpId))
		const removeIds = [...initialIds].filter(enpId => !selectedIds.has(enpId))
		try {
			for (const enpUserId of addIds) {
				await assignEnp.mutateAsync({ secretaryUserId: secretaryId, enpUserId })
			}
			for (const enpUserId of removeIds) {
				await unassignEnp.mutateAsync({ secretaryUserId: secretaryId, enpUserId })
			}
			toast.success("Secretary ENP assignments updated")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not update ENP assignments")
		}
	}

	if (!loading && !secretary) {
		return (
			<Card>
				<CardContent className="flex min-h-56 flex-col items-center justify-center gap-3 text-center">
					<p className="font-medium">Secretary not found</p>
					<p className="text-muted-foreground text-sm">
						The selected secretary account does not exist or is no longer available.
					</p>
					<Button
						variant="outline"
						nativeButton={false}
						render={<Link href={"/admin/secretaries" as Route} />}
					>
						Back to secretaries
					</Button>
				</CardContent>
			</Card>
		)
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Button
					variant="outline"
					nativeButton={false}
					render={<Link href={"/admin/secretaries" as Route} />}
					className="gap-2"
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
					Back
				</Button>
				<div className="flex flex-wrap items-center gap-2">
					<Button
						type="button"
						variant="outline"
						disabled={!hasChanges || saving}
						onClick={resetDraft}
					>
						Reset
					</Button>
					<Button
						type="button"
						disabled={!hasChanges || saving}
						onClick={() => void saveAssignments()}
					>
						<HugeiconsIcon icon={Tick02Icon} className="size-4" strokeWidth={2} />
						{saving ? "Saving..." : "Save assignments"}
					</Button>
				</div>
			</div>

			<Card>
				<CardHeader>
					<div className="flex flex-wrap items-start justify-between gap-4">
						<div className="space-y-1">
							<CardTitle>{secretary?.name ?? "Secretary assignments"}</CardTitle>
							<p className="text-muted-foreground text-sm">{secretary?.email}</p>
						</div>
						<div className="flex flex-wrap gap-2">
							<Badge variant="secondary" className="gap-1.5">
								<HugeiconsIcon icon={UserGroupIcon} className="size-3.5" strokeWidth={2} />
								{selectedCount} selected
							</Badge>
							{hasChanges ? (
								<Badge variant="outline">
									{addedCount} added / {removedCount} removed
								</Badge>
							) : null}
						</div>
					</div>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="relative max-w-md">
						<HugeiconsIcon
							icon={Search01Icon}
							className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
							strokeWidth={2}
						/>
						<Input
							value={search}
							onChange={event => setSearch(event.target.value)}
							placeholder="Search ENPs by name, email, or ID"
							className="pl-9"
						/>
					</div>

					<div className="overflow-hidden rounded-lg border">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead className="w-12">
										<Checkbox
											checked={allVisibleSelected}
											disabled={pageRows.length === 0 || loading}
											onCheckedChange={value => toggleVisible(value === true)}
											aria-label="Select all ENPs on this page"
										/>
									</TableHead>
									<TableHead>ENP</TableHead>
									<TableHead>Email</TableHead>
									<TableHead>Assignment status</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{loading ? (
									<TableRow>
										<TableCell colSpan={4}>
											<Skeleton className="h-9 w-full" />
										</TableCell>
									</TableRow>
								) : null}
								{!loading && pageRows.length === 0 ? (
									<TableRow>
										<TableCell
											colSpan={4}
											className="text-muted-foreground h-24 text-center text-sm"
										>
											No ENPs match this search.
										</TableCell>
									</TableRow>
								) : null}
								{!loading
									? pageRows.map(enp => (
											<EnpAssignmentRow
												key={enp.id}
												enp={enp}
												checked={selectedIds.has(enp.id)}
												secretaryId={secretaryId}
												onCheckedChange={checked => toggleEnp(enp.id, checked)}
											/>
										))
									: null}
							</TableBody>
						</Table>
					</div>

					<div className="flex flex-wrap items-center justify-between gap-3">
						<p className="text-muted-foreground text-sm">
							Showing {filteredEnps.length === 0 ? 0 : pageStart + 1}-
							{Math.min(pageStart + PAGE_SIZE, filteredEnps.length)} of {filteredEnps.length} ENPs
						</p>
						<div className="flex items-center gap-2">
							<Button
								type="button"
								variant="outline"
								disabled={safePage <= 1}
								onClick={() => setPage(current => Math.max(1, current - 1))}
							>
								Previous
							</Button>
							<span className="text-muted-foreground min-w-20 text-center text-sm tabular-nums">
								{safePage} / {totalPages}
							</span>
							<Button
								type="button"
								variant="outline"
								disabled={safePage >= totalPages}
								onClick={() => setPage(current => Math.min(totalPages, current + 1))}
							>
								Next
							</Button>
						</div>
					</div>
				</CardContent>
			</Card>
		</div>
	)
}

function EnpAssignmentRow({
	enp,
	checked,
	secretaryId,
	onCheckedChange,
}: {
	enp: AdminAssignableEnp
	checked: boolean
	secretaryId: string
	onCheckedChange: (checked: boolean) => void
}) {
	const assignedElsewhereCount = enp.assignedSecretaryIds.filter(id => id !== secretaryId).length
	return (
		<TableRow data-state={checked ? "selected" : undefined}>
			<TableCell>
				<Checkbox
					checked={checked}
					onCheckedChange={value => onCheckedChange(value === true)}
					aria-label={`Assign ${enp.name}`}
				/>
			</TableCell>
			<TableCell>
				<div className="space-y-0.5">
					<p className="font-medium">{enp.name}</p>
					<p className="text-muted-foreground text-xs">{enp.id}</p>
				</div>
			</TableCell>
			<TableCell>{enp.email}</TableCell>
			<TableCell>
				<div className="flex flex-wrap gap-2">
					{checked ? <Badge>Selected</Badge> : <Badge variant="outline">Not selected</Badge>}
					{assignedElsewhereCount > 0 ? (
						<Badge variant="secondary">
							Assigned to {assignedElsewhereCount} other secretary
							{assignedElsewhereCount === 1 ? "" : "ies"}
						</Badge>
					) : null}
				</div>
			</TableCell>
		</TableRow>
	)
}
