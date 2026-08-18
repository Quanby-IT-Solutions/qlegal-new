"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	ArrowLeft01Icon,
	CheckmarkCircle02Icon,
	Loading03Icon,
	Search01Icon,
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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAdminSecretariesQuery,
	useAdminSecretaryAssignableEnpsQuery,
	useAssignAdminSecretaryEnpMutation,
	useUnassignAdminSecretaryEnpMutation,
} from "@/features/admin/api/admin.hooks"

const PAGE_SIZE = 10

function matchesEnp(enp: AdminAssignableEnp, query: string): boolean {
	if (!query) return true
	const haystack = [
		enp.name,
		enp.email,
		enp.id,
		enp.subOrgName,
		enp.certificateStatus,
		enp.scCommissionStatus,
	]
		.filter(Boolean)
		.join(" ")
		.toLowerCase()
	return haystack.includes(query)
}

function certificateVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
	if (status === "certified") return "default"
	if (status === "revoked" || status === "rejected") return "destructive"
	if (status === "not_started") return "outline"
	return "secondary"
}

export function AdminSecretaryAssignmentsContent({ secretaryId }: { secretaryId: string }) {
	const secretariesQ = useAdminSecretariesQuery()
	const enpsQ = useAdminSecretaryAssignableEnpsQuery()
	const assignEnp = useAssignAdminSecretaryEnpMutation()
	const unassignEnp = useUnassignAdminSecretaryEnpMutation()

	const secretary = secretariesQ.data?.find(item => item.id === secretaryId) ?? null
	const enps = React.useMemo(() => enpsQ.data ?? [], [enpsQ.data])
	const initialAssigned = React.useMemo(
		() =>
			new Set(
				enps.filter(enp => enp.assignedSecretaryIds.includes(secretaryId)).map(enp => enp.id)
			),
		[enps, secretaryId]
	)

	const [selected, setSelected] = React.useState<Set<string>>(new Set())
	const [search, setSearch] = React.useState("")
	const [page, setPage] = React.useState(0)

	React.useEffect(() => {
		setSelected(new Set(initialAssigned))
	}, [initialAssigned])

	const query = search.trim().toLowerCase()
	const filtered = React.useMemo(() => enps.filter(enp => matchesEnp(enp, query)), [enps, query])
	const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
	const safePage = Math.min(page, pageCount - 1)
	const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)
	const visibleIds = pageRows.map(enp => enp.id)
	const visibleChecked = visibleIds.length > 0 && visibleIds.every(id => selected.has(id))
	const addedIds = [...selected].filter(id => !initialAssigned.has(id))
	const removedIds = [...initialAssigned].filter(id => !selected.has(id))
	const isSaving = assignEnp.isPending || unassignEnp.isPending

	React.useEffect(() => {
		setPage(0)
	}, [search])

	React.useEffect(() => {
		if (page === safePage) return
		setPage(safePage)
	}, [page, safePage])

	function toggleEnp(enpId: string, checked: boolean) {
		setSelected(current => {
			const next = new Set(current)
			if (checked) next.add(enpId)
			else next.delete(enpId)
			return next
		})
	}

	function toggleVisible(checked: boolean) {
		setSelected(current => {
			const next = new Set(current)
			for (const id of visibleIds) {
				if (checked) next.add(id)
				else next.delete(id)
			}
			return next
		})
	}

	async function saveChanges() {
		try {
			for (const enpUserId of addedIds) {
				await assignEnp.mutateAsync({ secretaryUserId: secretaryId, enpUserId })
			}
			for (const enpUserId of removedIds) {
				await unassignEnp.mutateAsync({ secretaryUserId: secretaryId, enpUserId })
			}
			toast.success("Secretary assignments saved")
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not save assignments"))
		}
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Button
					variant="outline"
					nativeButton={false}
					render={<Link href={"/admin/secretaries" as Route} />}
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
					Back
				</Button>
				<div className="flex flex-wrap items-center gap-2">
					<Badge variant="secondary">{selected.size} selected</Badge>
					<Badge variant={addedIds.length > 0 ? "default" : "outline"}>
						{addedIds.length} added
					</Badge>
					<Badge variant={removedIds.length > 0 ? "destructive" : "outline"}>
						{removedIds.length} removed
					</Badge>
				</div>
			</div>

			<Card>
				<CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
					<div className="space-y-1">
						<CardTitle>{secretary?.name ?? "Secretary"}</CardTitle>
						<p className="text-muted-foreground text-sm">
							{secretary?.email ?? "Loading account details..."}
						</p>
					</div>
					{secretary ? (
						<Badge variant={secretary.isActive ? "default" : "destructive"}>
							{secretary.isActive ? "Active" : "Deactivated"}
						</Badge>
					) : null}
				</CardHeader>
				<CardContent className="space-y-4">
					{secretariesQ.isError || enpsQ.isError ? (
						<div className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
							Could not load assignment data. Refresh and try again.
						</div>
					) : null}
					{!secretariesQ.isPending && !secretary ? (
						<div className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
							Secretary account not found.
						</div>
					) : null}

					<div className="flex flex-wrap items-center gap-3">
						<div className="relative max-w-sm flex-1">
							<HugeiconsIcon
								icon={Search01Icon}
								className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
								strokeWidth={2}
							/>
							<Input
								value={search}
								onChange={event => setSearch(event.target.value)}
								placeholder="Search ENPs..."
								className="pl-9"
							/>
						</div>
						<Button
							type="button"
							variant="outline"
							disabled={isSaving || enpsQ.isPending}
							onClick={() => setSelected(new Set(initialAssigned))}
						>
							Reset
						</Button>
						<Button
							type="button"
							disabled={
								isSaving ||
								!secretary?.isActive ||
								(addedIds.length === 0 && removedIds.length === 0)
							}
							onClick={() => void saveChanges()}
						>
							{isSaving ? (
								<HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin" />
							) : (
								<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4" />
							)}
							{isSaving ? "Saving..." : "Save"}
						</Button>
					</div>

					<div className="overflow-x-auto rounded-lg border">
						<Table>
							<TableHeader>
								<TableRow className="hover:bg-transparent">
									<TableHead className="w-12">
										<Checkbox
											checked={visibleChecked}
											disabled={visibleIds.length === 0 || !secretary?.isActive}
											onCheckedChange={value => toggleVisible(value === true)}
											aria-label="Select visible ENPs"
										/>
									</TableHead>
									<TableHead className="min-w-[14rem]">ENP</TableHead>
									<TableHead>Organization</TableHead>
									<TableHead>Certificate</TableHead>
									<TableHead>SC status</TableHead>
									<TableHead>Assignments</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{enpsQ.isPending ? <AssignmentRowsSkeleton /> : null}
								{!enpsQ.isPending &&
									pageRows.map(enp => {
										const checked = selected.has(enp.id)
										const alreadyAssignedElsewhere = enp.assignedSecretaryIds.filter(
											id => id !== secretaryId
										).length
										return (
											<TableRow key={enp.id}>
												<TableCell>
													<Checkbox
														checked={checked}
														disabled={!secretary?.isActive}
														onCheckedChange={value => toggleEnp(enp.id, value === true)}
														aria-label={`Assign ${enp.name}`}
													/>
												</TableCell>
												<TableCell>
													<div className="space-y-0.5">
														<p className="font-medium">{enp.name}</p>
														<p className="text-muted-foreground text-xs">{enp.email}</p>
													</div>
												</TableCell>
												<TableCell className="text-sm">
													{enp.subOrgName ?? <span className="text-muted-foreground">—</span>}
												</TableCell>
												<TableCell>
													<Badge variant={certificateVariant(enp.certificateStatus)}>
														{enp.certificateStatus}
													</Badge>
												</TableCell>
												<TableCell className="text-sm">
													{enp.scCommissionStatus ?? (
														<span className="text-muted-foreground">—</span>
													)}
												</TableCell>
												<TableCell>
													<div className="flex flex-wrap gap-1.5">
														{checked ? <Badge>Selected</Badge> : null}
														{alreadyAssignedElsewhere > 0 ? (
															<Badge variant="secondary">{alreadyAssignedElsewhere} other</Badge>
														) : null}
													</div>
												</TableCell>
											</TableRow>
										)
									})}
								{!enpsQ.isPending && filtered.length === 0 ? (
									<TableRow>
										<TableCell colSpan={6} className="text-muted-foreground py-8 text-center">
											No ENPs match the current search.
										</TableCell>
									</TableRow>
								) : null}
							</TableBody>
						</Table>
					</div>

					<div className="flex flex-wrap items-center justify-between gap-3">
						<p className="text-muted-foreground text-sm">
							Showing {filtered.length === 0 ? 0 : safePage * PAGE_SIZE + 1}-
							{Math.min((safePage + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
						</p>
						<div className="flex items-center gap-2">
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={safePage === 0}
								onClick={() => setPage(current => Math.max(0, current - 1))}
							>
								Previous
							</Button>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={safePage >= pageCount - 1}
								onClick={() => setPage(current => current + 1)}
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

function AssignmentRowsSkeleton() {
	return Array.from({ length: 5 }).map((_, index) => (
		<TableRow key={index}>
			<TableCell>
				<Skeleton className="size-4" />
			</TableCell>
			<TableCell>
				<div className="space-y-2">
					<Skeleton className="h-4 w-40" />
					<Skeleton className="h-3 w-52" />
				</div>
			</TableCell>
			<TableCell>
				<Skeleton className="h-4 w-28" />
			</TableCell>
			<TableCell>
				<Skeleton className="h-5 w-20 rounded-full" />
			</TableCell>
			<TableCell>
				<Skeleton className="h-4 w-20" />
			</TableCell>
			<TableCell>
				<Skeleton className="h-5 w-20 rounded-full" />
			</TableCell>
		</TableRow>
	))
}
